import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import type { OnDestroy } from '@angular/core';
import { IonButtons, IonCol, IonContent, IonGrid, IonHeader, IonMenuButton, IonRow, IonTitle, IonToolbar } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';

type CampoScheda =
  | { id: number; nome: string; tipo: 'A'; valore: boolean }
  | { id: number; nome: string; tipo: 'N' | 'O'; valore: number | null }
  | { id: number; nome: string; tipo: 'L'; valore: string | null };

interface SchedaPersonaggio {
  nome_personaggio: string;
  campi: CampoScheda[];
}

@Component({
  selector: 'app-tab1',
  templateUrl: './tab1.page.html',
  styleUrls: ['./tab1.page.scss'],
  imports: [IonGrid, IonRow, IonCol, IonButtons, IonContent, IonHeader, IonMenuButton, IonTitle, IonToolbar],
})
export class Tab1Page implements OnDestroy {
  private readonly http = inject(HttpClient);
  private generation = 0;

  protected readonly scheda = signal<SchedaPersonaggio | null>(null);
  protected readonly campiLista = computed(() => this.scheda()?.campi.filter((campo) => campo.tipo === 'L') ?? []);
  protected readonly campiNumerici = computed(() => this.scheda()?.campi.filter((campo) => campo.tipo === 'N') ?? []);
  protected readonly mostraTuttiOpzionali = signal(true);
  protected readonly campiOpzionali = computed(() => this.scheda()?.campi.filter((campo) => campo.tipo === 'O') ?? []);
  protected readonly caratteristicheOpzionali = computed(() => {
    const campi = this.campiOpzionali();
    return this.mostraTuttiOpzionali() ? campi : campi.filter((campo) => campo.valore !== null && campo.valore !== 0);
  });
  protected readonly attributiAttivi = computed(
    () => this.scheda()?.campi.filter((campo) => campo.tipo === 'A' && campo.valore === true) ?? [],
  );
  protected readonly error = signal('');

  protected changeMostraTuttiOpzionali(event: Event): void {
    const checkbox = event.target;
    if (checkbox instanceof HTMLInputElement) this.mostraTuttiOpzionali.set(checkbox.checked);
  }

  ionViewWillEnter(): void {
    const generation = ++this.generation;
    this.scheda.set(null);
    this.error.set('');
    void this.loadScheda(generation);
  }

  ionViewWillLeave(): void {
    this.generation++;
    this.scheda.set(null);
    this.error.set('');
  }

  ngOnDestroy(): void {
    this.ionViewWillLeave();
  }

  private async loadScheda(generation: number): Promise<void> {
    try {
      const scheda = await firstValueFrom(this.http.get<SchedaPersonaggio>('/lucisapp-api/scheda.php'));
      if (generation === this.generation) this.scheda.set(scheda);
    } catch (error) {
      if (generation !== this.generation) return;
      console.error('Impossibile caricare la scheda', error);
      this.error.set('Impossibile caricare la scheda. Riprova.');
    }
  }
}
