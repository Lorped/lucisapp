import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { ToastController } from '@ionic/angular';
import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import type { MessagePayload } from 'firebase/messaging';
import { firstValueFrom, Subject } from 'rxjs';

import { firebaseConfig } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class PushNotificationService {
  private readonly http = inject(HttpClient);
  private readonly toastController = inject(ToastController);
  private readonly messageReceived = new Subject<void>();
  readonly message$ = this.messageReceived.asObservable();
  private listening = false;

  async setup(): Promise<void> {
    try {
      if (Capacitor.isNativePlatform() || !(await isSupported())) {
        console.warn('Le notifiche push non sono supportate su questo browser/dispositivo');
        return;
      }

      if ((await Notification.requestPermission()) !== 'granted') {
        console.warn("Permesso per le notifiche push negato dall'utente");
        return;
      }

      const messaging = getMessaging(initializeApp(firebaseConfig));
      if (!this.listening) {
        onMessage(messaging, (payload) => {
          this.messageReceived.next();
          void this.showMessage(payload);
        });
        this.listening = true;
      }

      // Scope dedicato, per non sostituire il service worker di Angular.
      const registration = await navigator.serviceWorker.register('firebase-messaging-sw.js', {
        scope: '/firebase-messaging-scope/',
      });
      const token = await getToken(messaging, {
        vapidKey: firebaseConfig.vapidKey,
        serviceWorkerRegistration: registration,
      });

      await firstValueFrom(this.http.post('/lucisapp-api/push.php', { token }));
    } catch (error) {
      console.error('Impossibile configurare le notifiche push', error);
    }
  }

  // Con l'app in primo piano il browser non mostra la notifica da solo.
  private async showMessage(payload: MessagePayload): Promise<void> {
    const toast = await this.toastController.create({
      header: payload.notification?.title ?? payload.data?.['title'] ?? 'LUCIS',
      message: payload.notification?.body ?? payload.data?.['body'] ?? '',
      position: 'top',
      buttons: [{ text: 'Chiudi', role: 'cancel' }],
    });
    await toast.present();
  }
}
