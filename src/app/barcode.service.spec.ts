import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AuthService } from './auth.service';
import { BarcodeService } from './barcode.service';

describe('BarcodeService', () => {
  let auth: AuthService;
  let barcode: BarcodeService;
  let http: HttpTestingController;
  const user = { id: '18446744073709551615', userid: 'utente', eventId: 1 };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    barcode = TestBed.inject(BarcodeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the logged-in sheet and preserves leading zeroes in the barcode', async () => {
    const login = auth.login('utente', 'password');
    http.expectOne('/lucisapp-api/auth.php').flush({ user });
    expect(await login).toBe(true);

    const scan = barcode.scan('000123');
    const request = http.expectOne('/lucisapp-api/barcode.php');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ id_scheda: user.id, barcode: '000123' });
    const response = {
      nomeoggetto: 'Baule',
      descrizione: 'Descrizione',
      esito: [{ motivo: 'Forza', descrizione: 'Opzione' }],
      domanda: 'Domanda?',
      r1: 'Sì',
      r2: 'No',
      enigma: 'Enigma',
      soluzione: 'Soluzione',
      premio: 'Premio',
    };
    request.flush(response);
    expect(await scan).toEqual(response);
  });

  it('restores the server session when the in-memory user is absent', async () => {
    const scan = barcode.scan('123');
    http.expectOne('/lucisapp-api/auth.php').flush({ user });
    await Promise.resolve();
    await Promise.resolve();
    const request = http.expectOne('/lucisapp-api/barcode.php');
    expect(request.request.body).toEqual({ id_scheda: user.id, barcode: '123' });
    request.flush({ nomeoggetto: 'Errore', descrizione: 'oggetto non riconosciuto' });
    expect(await scan).toEqual({ nomeoggetto: 'Errore', descrizione: 'oggetto non riconosciuto' });
    expect(auth.user()).toEqual(user);
  });

  it('reports an expired session without requesting the barcode', async () => {
    auth.error.set('Errore precedente');
    const scan = barcode.scan('123');
    const rejected = expect(scan).rejects.toThrow('Autenticazione richiesta.');
    http.expectOne('/lucisapp-api/auth.php').flush({}, { status: 401, statusText: 'Unauthorized' });
    await rejected;
    http.expectNone((req) => req.url === '/lucisapp-api/barcode.php');
  });

  it('reports a network error when restoring the session fails', async () => {
    const scan = barcode.scan('123');
    const rejected = expect(scan).rejects.toThrow('Errore di rete.');
    http.expectOne('/lucisapp-api/auth.php').error(new ProgressEvent('error'));
    await rejected;
    http.expectNone((req) => req.url === '/lucisapp-api/barcode.php');
  });

  it('propagates backend errors and rejects invalid barcode strings', async () => {
    const login = auth.login('utente', 'password');
    http.expectOne('/lucisapp-api/auth.php').flush({ user });
    await login;

    const scan = barcode.scan('123');
    const rejected = expect(scan).rejects.toMatchObject({ status: 503 });
    http
      .expectOne((req) => req.url === '/lucisapp-api/barcode.php')
      .flush({ error: 'Servizio non disponibile' }, { status: 503, statusText: 'Service Unavailable' });
    await rejected;
    await expect(barcode.scan('')).rejects.toThrow('Barcode non valido.');
    await expect(barcode.scan('12a')).rejects.toThrow('Barcode non valido.');
    await expect(barcode.scan('1'.repeat(26))).rejects.toThrow('Barcode non valido.');
    http.expectNone((req) => req.url === '/lucisapp-api/barcode.php');
  });
});
