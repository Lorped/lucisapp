import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ToastController } from '@ionic/angular';
import { vi } from 'vitest';

import { PushNotificationService } from './push-notification.service';

const firebase = vi.hoisted(() => ({
  isSupported: vi.fn(),
  getToken: vi.fn(),
  onMessage: vi.fn(),
}));

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/messaging', () => ({ ...firebase, getMessaging: () => ({}) }));

describe('PushNotificationService', () => {
  const register = vi.fn().mockResolvedValue({});
  const requestPermission = vi.fn();
  let service: PushNotificationService;
  let http: HttpTestingController;

  beforeEach(() => {
    firebase.isSupported.mockResolvedValue(true);
    firebase.getToken.mockResolvedValue('token-test');
    firebase.onMessage.mockClear();
    register.mockClear();
    requestPermission.mockResolvedValue('granted');
    vi.stubGlobal('Notification', { requestPermission });
    vi.stubGlobal('navigator', { serviceWorker: { register } });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ToastController, useValue: {} }],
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
});
