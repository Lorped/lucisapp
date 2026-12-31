import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { PushNotificationService } from '../push-notification.service';

import { Tab3Page } from './tab3.page';

describe('Tab3Page', () => {
  let http: HttpTestingController;
  let notifications: Subject<void>;

  beforeEach(() => {
    notifications = new Subject<void>();
    TestBed.configureTestingModule({
      imports: [Tab3Page],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PushNotificationService, useValue: { message$: notifications.asObservable() } },
      ],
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

  it('refreshes for notifications only while active, ignoring older responses', async () => {
    const fixture = TestBed.createComponent(Tab3Page);
    fixture.componentInstance.ionViewWillEnter();
    const initialRequest = http.expectOne('/lucisapp-api/messaggi.php');

    notifications.next();
    const refresh = http.expectOne('/lucisapp-api/messaggi.php');
    refresh.flush({ messaggi: [{ id: 2, ora: '12:00', mittente: 'Narrazione', testo: 'Nuovo' }] });
    await fixture.whenStable();
    initialRequest.flush({ messaggi: [{ id: 1, ora: '11:00', mittente: 'Narrazione', testo: 'Vecchio' }] });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nuovo');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Vecchio');
    fixture.componentInstance.ionViewWillLeave();
    notifications.next();
    http.expectNone('/lucisapp-api/messaggi.php');
  });

  it('refreshes on return to the foreground only when the page is active', async () => {
    const fixture = TestBed.createComponent(Tab3Page);
    fixture.componentInstance.ionViewWillEnter();
    http.expectOne('/lucisapp-api/messaggi.php').flush({ messaggi: [] });
    await fixture.whenStable();

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    http.expectNone('/lucisapp-api/messaggi.php');
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    http.expectOne('/lucisapp-api/messaggi.php').flush({ messaggi: [] });
    await fixture.whenStable();
    fixture.componentInstance.ionViewWillLeave();
    document.dispatchEvent(new Event('visibilitychange'));
    http.expectNone('/lucisapp-api/messaggi.php');
    vi.restoreAllMocks();
  });
});
