import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ToastController } from '@ionic/angular';

import type { PushNotificationService as PushNotificationServiceType } from './push-notification.service';

const firebase = {
  isSupported: vi.fn(),
  getToken: vi.fn(),
  onMessage: vi.fn(),
};

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));

describe('PushNotificationService', () => {
  let PushNotificationService: typeof PushNotificationServiceType;
  const register = vi.fn().mockResolvedValue({});
  const requestPermission = vi.fn();
  const present = vi.fn().mockResolvedValue(undefined);
  const createToast = vi.fn().mockResolvedValue({ present });
  let service: PushNotificationServiceType;
  let http: HttpTestingController;

  beforeAll(async () => {
    vi.doMock('firebase/messaging', () => ({ ...firebase, getMessaging: () => ({}) }));
    ({ PushNotificationService } = await import('./push-notification.service'));
  });

  afterAll(() => vi.doUnmock('firebase/messaging'));

  beforeEach(() => {
    firebase.isSupported.mockResolvedValue(true);
    firebase.getToken.mockResolvedValue('token-test');
    firebase.onMessage.mockClear();
    register.mockClear();
    createToast.mockClear();
    present.mockClear();
    requestPermission.mockResolvedValue('granted');
    vi.stubGlobal('Notification', { requestPermission });
    vi.stubGlobal('navigator', { serviceWorker: { register } });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastController, useValue: { create: createToast } },
      ],
    });
    service = TestBed.inject(PushNotificationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('registers the token, listening to foreground messages only once', async () => {
    for (let login = 0; login < 2; login++) {
      const setup = service.setup();
      const request = await vi.waitFor(() => http.expectOne('/lucisapp-api/push.php'));
      expect(request.request.body).toEqual({ token: 'token-test' });
      request.flush({ ok: true });
      await setup;
    }
    expect(firebase.onMessage).toHaveBeenCalledOnce();
  });

  it('does not request a token without permission', async () => {
    requestPermission.mockResolvedValue('denied');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await service.setup();
    expect(register).not.toHaveBeenCalled();
    http.expectNone('/lucisapp-api/push.php');
  });

  it('emits a refresh event and displays foreground notifications', async () => {
    const received = vi.fn();
    service.message$.subscribe(received);
    const setup = service.setup();
    const request = await vi.waitFor(() => http.expectOne('/lucisapp-api/push.php'));
    request.flush({ ok: true });
    await setup;

    const callback = firebase.onMessage.mock.calls[0][1] as (payload: {
      notification: { title: string; body: string };
    }) => void;
    callback({
      notification: { title: 'Narrazione', body: 'Nuovo messaggio' },
    });

    expect(received).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(present).toHaveBeenCalledOnce());
    expect(createToast).toHaveBeenCalledWith(
      expect.objectContaining({ header: 'Narrazione', message: 'Nuovo messaggio' }),
    );
  });
});
