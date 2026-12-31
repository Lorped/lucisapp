import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import type { OnDestroy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';

import { PushNotificationService } from '../push-notification.service';

interface Messaggio {
  id: number;
  ora: string;
  mittente: string;
  testo: string;
}

@Component({
  selector: 'app-tab3',
  templateUrl: './tab3.page.html',
  styleUrls: ['./tab3.page.scss'],
  host: {
    '(document:visibilitychange)': 'onVisibilityChange()',
  },
  imports: [IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonMenuButton, IonTitle, IonToolbar],
})
export class Tab3Page implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly pushNotifications = inject(PushNotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private generation = 0;
  private active = false;

  protected readonly messaggi = signal<Messaggio[] | null>(null);
  protected readonly error = signal('');

  constructor() {
    this.pushNotifications.message$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.active) this.refreshMessaggi();
    });
  }

  ionViewWillEnter(): void {
    this.active = true;
    this.refreshMessaggi();
  }

  // I messaggi vengono scartati, per non mostrarli a un altro utente dopo il logout.
  ionViewWillLeave(): void {
    this.active = false;
    this.generation++;
    this.messaggi.set(null);
    this.error.set('');
  }

  ngOnDestroy(): void {
    this.ionViewWillLeave();
  }

  protected onVisibilityChange(): void {
    if (this.active && document.visibilityState === 'visible') this.refreshMessaggi();
  }

  private refreshMessaggi(): void {
    const generation = ++this.generation;
    this.error.set('');
    void this.loadMessaggi(generation);
  }

  private async loadMessaggi(generation: number): Promise<void> {
    try {
      const response = await firstValueFrom(this.http.get<{ messaggi: Messaggio[] }>('/lucisapp-api/messaggi.php'));
      if (generation === this.generation) this.messaggi.set(response.messaggi);
    } catch (error) {
      if (generation !== this.generation) return;
      console.error('Impossibile caricare i messaggi', error);
      this.error.set('Impossibile caricare i messaggi. Riprova.');
    }
  }
}
