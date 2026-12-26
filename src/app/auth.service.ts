import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

interface AuthUser {
  id: string;
  userid: string;
  eventId: number;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly url = '/lucisapp-api/auth.php';
  readonly user = signal<AuthUser | null>(null);
  readonly error = signal('');

  async login(userid: string, password: string): Promise<boolean> {
    this.error.set('');
    try {
      const response = await firstValueFrom(this.http.post<{ user: AuthUser }>(this.url, { userid, password }));
      this.user.set(response.user);
      return true;
    } catch (error) {
      this.user.set(null);
      this.error.set(this.errorMessage(error));
      return false;
    }
  }

  async restoreSession(): Promise<boolean> {
    try {
      const response = await firstValueFrom(this.http.get<{ user: AuthUser }>(this.url));
      this.user.set(response.user);
      this.error.set('');
      return true;
    } catch (error) {
      this.user.set(null);
      if (!(error instanceof HttpErrorResponse && error.status === 401)) {
        this.error.set(this.errorMessage(error));
      }
      return false;
    }
  }

  async logout(): Promise<boolean> {
    this.error.set('');
    try {
      await firstValueFrom(this.http.post(`${this.url}?action=logout`, {}));
      this.user.set(null);
      return true;
    } catch {
      this.error.set('Impossibile uscire. Controlla la connessione e riprova.');
      return false;
    }
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400 || error.status === 401) return 'Utente o password errati.';
      if (error.status === 403 && error.error?.code === 'EVENTO_ONHOLD') return 'Evento non attivo.';
      if (error.status === 409) return 'Utenza non univoca. Contatta il gestore.';
      if (error.status === 0) return 'Errore di rete. Controlla la connessione e riprova.';
    }
    return 'Servizio non disponibile. Riprova più tardi.';
  }
}
