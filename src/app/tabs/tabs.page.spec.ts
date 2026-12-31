import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { MenuController } from '@ionic/angular';

import { AuthService } from '../auth.service';

import { TabsPage } from './tabs.page';

describe('TabsPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: {} },
        { provide: MenuController, useValue: { close: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the required message as the logged-in user to Narrazione', async () => {
    const auth = TestBed.inject(AuthService);
    auth.user.set({ id: '42', userid: 'utente', eventId: 7 });
    const page = TestBed.runInInjectionContext(() => new TabsPage());
    page['requestText'].setValue('   ');

    await page['sendRequest']();
    expect(page['requestText'].touched).toBe(true);
    http.expectNone('/lucisapp-api/user2master.php');

    page['requestText'].setValue('  Ho bisogno di aiuto  ');
    const sending = page['sendRequest']();
    const request = http.expectOne('/lucisapp-api/user2master.php');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ id_scheda: '42', testo: 'Ho bisogno di aiuto' });
    request.flush({ ok: true }, { status: 201, statusText: 'Created' });
    await sending;

    expect(page['requestSent']()).toBe(true);
  });
});
