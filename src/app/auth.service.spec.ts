import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  const url = '/lucisapp-api/auth.php';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('authenticates, restores and closes the server session', async () => {
    const login = auth.login('utente', 'password');
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ userid: 'utente', password: 'password' });
    const user = { id: '1', userid: 'utente', eventId: 1 };
    request.flush({ user });
    expect(await login).toBe(true);
    expect(auth.user()).toEqual(user);

    const restore = auth.restoreSession();
    http.expectOne(url).flush({ user });
    expect(await restore).toBe(true);

    const logout = auth.logout();
    http.expectOne(`${url}?action=logout`).flush({ ok: true });
    expect(await logout).toBe(true);
    expect(auth.user()).toBeNull();
  });

  it.each([
    [401, {}, 'Utente o password errati.'],
    [403, { code: 'EVENTO_ONHOLD' }, 'Evento non attivo.'],
    [409, {}, 'Utenza non univoca. Contatta il gestore.'],
    [503, {}, 'Servizio non disponibile. Riprova più tardi.'],
  ])('reports status %s', async (status, body, message) => {
    const login = auth.login('utente', 'password');
    http.expectOne(url).flush(body, { status, statusText: 'Error' });
    expect(await login).toBe(false);
    expect(auth.error()).toBe(message);
  });

  it('reports network errors while restoring the session', async () => {
    const restore = auth.restoreSession();
    http.expectOne(url).error(new ProgressEvent('error'));
    expect(await restore).toBe(false);
    expect(auth.error()).toContain('Errore di rete');
  });
});
