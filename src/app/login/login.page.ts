import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonInputPasswordToggle,
  IonItem,
  IonList,
  IonTitle,
  IonToolbar,
  MenuController,
  IonRow,
  IonCol,
  IonText,
} from '@ionic/angular';

import { AuthService } from '../auth.service';
import { PushNotificationService } from '../push-notification.service';
import { ThemeService } from '../theme.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  imports: [
    IonText,
    IonCol,
    IonRow,
    ReactiveFormsModule,
    IonButton,
    IonContent,
    IonHeader,
    IonInput,
    IonInputPasswordToggle,
    IonItem,
    IonList,
    IonTitle,
    IonToolbar,
  ],
})
export class LoginPage {
  protected readonly auth = inject(AuthService);
  protected readonly loading = signal(false);
  protected readonly isDarkMode = inject(ThemeService).isDark;
  private readonly router = inject(Router);
  private readonly menuController = inject(MenuController);
  private readonly pushNotifications = inject(PushNotificationService);
  protected readonly form = new FormGroup({
    userid: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected async login(): Promise<void> {
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    try {
      const { userid, password } = this.form.getRawValue();
      if (await this.auth.login(userid, password)) {
        this.form.controls.password.reset();
        // Non attendere: la richiesta di permesso non deve bloccare l'accesso.
        void this.pushNotifications.setup();
        await this.menuController.close('main-menu');
        await this.router.navigateByUrl('/tabs/tab1');
      }
    } finally {
      this.loading.set(false);
    }
  }
}
