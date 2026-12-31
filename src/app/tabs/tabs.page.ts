import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonText,
  IonItem,
  IonLabel,
  IonList,
  IonMenu,
  IonMenuToggle,
  IonModal,
  IonTabBar,
  IonTabButton,
  IonTabs,
  IonTitle,
  IonToggle,
  IonToolbar,
  MenuController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { contractOutline, keypadOutline, logOutOutline, logoAppflow, personOutline } from 'ionicons/icons';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../auth.service';
import { ThemeService } from '../theme.service';

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
  imports: [
    ReactiveFormsModule,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonText,
    IonItem,
    IonLabel,
    IonList,
    IonMenu,
    IonMenuToggle,
    IonModal,
    IonTabBar,
    IonTabButton,
    IonTabs,
    IonTitle,
    IonToggle,
    IonToolbar,
  ],
})
export class TabsPage {
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  protected readonly isArbitroOpen = signal(false);
  protected readonly requestText = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      Validators.maxLength(2048),
      (control) => (control.value.trim() ? null : { blank: true }),
    ],
  });
  protected readonly requestForm = new FormGroup({ testo: this.requestText });
  protected readonly requestPending = signal(false);
  protected readonly requestError = signal('');
  protected readonly requestSent = signal(false);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly menuController = inject(MenuController);

  constructor() {
    addIcons({ contractOutline, keypadOutline, logOutOutline, logoAppflow, personOutline });
  }

  protected toggleDark(event: CustomEvent<{ checked: boolean }>): void {
    this.theme.setDark(event.detail.checked);
  }

  protected openArbitroModal(): void {
    this.requestText.reset();
    this.requestError.set('');
    this.requestSent.set(false);
    this.isArbitroOpen.set(true);
  }

  protected async sendRequest(): Promise<void> {
    if (this.requestPending()) return;
    if (this.requestText.invalid) {
      this.requestText.markAsTouched();
      return;
    }

    const user = this.auth.user();
    if (!user) {
      this.requestError.set('Sessione scaduta. Effettua nuovamente il login.');
      return;
    }

    this.requestPending.set(true);
    this.requestError.set('');
    this.requestSent.set(false);
    try {
      await firstValueFrom(
        this.http.post('/lucisapp-api/user2master.php', {
          id_scheda: user.id,
          testo: this.requestText.value.trim(),
        }),
      );
      this.requestText.reset();
      this.requestSent.set(true);
    } catch (error) {
      console.error('Impossibile inviare la richiesta alla Narrazione', error);
      this.requestError.set(this.requestErrorMessage(error));
    } finally {
      this.requestPending.set(false);
    }
  }

  protected async logout(): Promise<void> {
    await this.menuController.close('main-menu');
    if (await this.auth.logout()) await this.router.navigateByUrl('/login');
  }

  private requestErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) return 'Sessione scaduta. Effettua nuovamente il login.';
      if (error.status === 403 && error.error?.code === 'EVENTO_ONHOLD') return 'Evento non attivo.';
      if (error.status === 0) return 'Errore di rete. Controlla la connessione e riprova.';
    }
    return 'Impossibile inviare la richiesta. Riprova più tardi.';
  }

  ionViewDidEnter(): void {
    void this.menuController.close('main-menu');
  }
}
