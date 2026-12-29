import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Tab3Page } from './tab3.page';

describe('Tab3Page', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Tab3Page],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows the messages in the order received', async () => {
    const fixture = TestBed.createComponent(Tab3Page);
    fixture.componentInstance.ionViewWillEnter();
    http.expectOne('/lucisapp-api/messaggi.php').flush({
      messaggi: [
        { id: 2, ora: '2026-01-01 12:00:00', mittente: 'Narrazione', testo: 'Recente' },
        { id: 1, ora: '2026-01-01 10:00:00', mittente: 'Aria', testo: 'Vecchio' },
      ],
    });
    await fixture.whenStable();

    const items = (fixture.nativeElement as HTMLElement).querySelectorAll('ion-item');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('Narrazione: Recente');
    expect(items[1].textContent).toContain('Aria: Vecchio');
  });

  it('reports a loading error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = TestBed.createComponent(Tab3Page);
      fixture.componentInstance.ionViewWillEnter();
      http.expectOne('/lucisapp-api/messaggi.php').flush({}, { status: 503, statusText: 'Service Unavailable' });
      await fixture.whenStable();

      const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
      expect(alert?.textContent).toContain('Impossibile caricare i messaggi');
    } finally {
      log.mockRestore();
    }
  });
});
