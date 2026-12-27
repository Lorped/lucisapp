import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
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

import { AuthService } from '../auth.service';
import { ThemeService } from '../theme.service';

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
  imports: [
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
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
  private readonly router = inject(Router);
  private readonly menuController = inject(MenuController);

  constructor() {
    addIcons({ contractOutline, keypadOutline, logOutOutline, logoAppflow, personOutline });
  }

  protected toggleDark(event: CustomEvent<{ checked: boolean }>): void {
    this.theme.setDark(event.detail.checked);
  }

  protected async logout(): Promise<void> {
    await this.menuController.close('main-menu');
    if (await this.auth.logout()) await this.router.navigateByUrl('/login');
  }

  ionViewDidEnter(): void {
    void this.menuController.close('main-menu');
  }
}
