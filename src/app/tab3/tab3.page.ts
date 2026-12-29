import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import type { OnDestroy } from '@angular/core';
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
  imports: [IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonMenuButton, IonTitle, IonToolbar],
})
export class Tab3Page implements OnDestroy {
  private readonly http = inject(HttpClient);
  private generation = 0;

  protected readonly messaggi = signal<Messaggio[] | null>(null);
  protected readonly error = signal('');

  ionViewWillEnter(): void {
    const generation = ++this.generation;
    this.error.set('');
    void this.loadMessaggi(generation);
  }

  // I messaggi vengono scartati, per non mostrarli a un altro utente dopo il logout.
  ionViewWillLeave(): void {
    this.generation++;
    this.messaggi.set(null);
    this.error.set('');
  }

  ngOnDestroy(): void {
    this.ionViewWillLeave();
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
