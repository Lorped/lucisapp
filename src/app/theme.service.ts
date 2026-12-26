import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly isDark = signal(localStorage.getItem('LUCISdarkmode') === 'true');

  constructor() {
    this.applyPalette();
  }

  setDark(isDark: boolean): void {
    this.isDark.set(isDark);
    this.applyPalette();
    localStorage.setItem('LUCISdarkmode', String(isDark));
  }

  private applyPalette(): void {
    document.documentElement.classList.toggle('ion-palette-dark', this.isDark());
    document.documentElement.classList.remove('ion-palette-light');
  }
}
