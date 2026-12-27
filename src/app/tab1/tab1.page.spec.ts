import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Tab1Page } from './tab1.page';

describe('Tab1Page', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Tab1Page],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the character and typed fields when entering the page', async () => {
    const page = TestBed.createComponent(Tab1Page).componentInstance;
    page.ionViewWillEnter();
    const request = http.expectOne('/lucisapp-api/scheda.php');
    expect(request.request.method).toBe('GET');
    const response = {
      nome_personaggio: 'Aria',
      campi: [
        { id: 1, nome: 'Magia', tipo: 'A', valore: false },
        { id: 2, nome: 'Forza', tipo: 'N', valore: 0 },
        { id: 3, nome: 'Clan', tipo: 'L', valore: 'Lupi' },
      ],
    };
    request.flush(response);
    await Promise.resolve();
    expect(page['scheda']()).toEqual(response);
    expect(page['error']()).toBe('');
  });

  it('discards an old response after leaving and re-entering', async () => {
    const page = TestBed.createComponent(Tab1Page).componentInstance;
    page.ionViewWillEnter();
    const oldRequest = http.expectOne('/lucisapp-api/scheda.php');
    page.ionViewWillLeave();
    page.ionViewWillEnter();
    const newRequest = http.expectOne('/lucisapp-api/scheda.php');
    newRequest.flush({ nome_personaggio: 'Nuovo', campi: [] });
    await Promise.resolve();
    oldRequest.flush({ nome_personaggio: 'Precedente', campi: [] });
    await Promise.resolve();
    expect(page['scheda']()?.nome_personaggio).toBe('Nuovo');
    page.ionViewWillLeave();
    expect(page['scheda']()).toBeNull();
  });

  it('records and logs a loading error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const page = TestBed.createComponent(Tab1Page).componentInstance;
      page.ionViewWillEnter();
      http.expectOne('/lucisapp-api/scheda.php').flush({}, { status: 503, statusText: 'Service Unavailable' });
      await Promise.resolve();
      expect(page['scheda']()).toBeNull();
      expect(page['error']()).toBe('Impossibile caricare la scheda. Riprova.');
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
