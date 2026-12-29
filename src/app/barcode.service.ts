import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthService } from './auth.service';

export interface BarcodeOption {
  motivo: string;
  descrizione: string;
}

export interface BarcodeResponse {
  nomeoggetto: string;
  descrizione: string;
  esito?: BarcodeOption[];
  domanda?: string;
  r1?: string;
  r2?: string;
  enigma?: string;
  soluzione?: string;
  premio?: string;
  enigma_risolto?: boolean;
  premio_enigma?: string | null;
}

export interface ScanHistoryEntry {
  nomeoggetto: string;
  descrizione: string;
  data_scansione: string;
  esito: BarcodeOption[];
  enigma_risolto: boolean;
  premio_enigma: string | null;
}

export interface EnigmaResponse {
  corretta: boolean;
  premio?: string | null;
}

@Injectable({ providedIn: 'root' })
export class BarcodeService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  async scan(barcode: string): Promise<BarcodeResponse> {
    if (!/^[0-9]{1,25}$/.test(barcode)) {
      throw new Error('Barcode non valido.');
    }

    if (!this.auth.user() && !(await this.auth.restoreSession())) {
      throw new Error(this.auth.error() || 'Autenticazione richiesta.');
    }
    const user = this.auth.user();
    if (!user) {
      throw new Error('Autenticazione richiesta.');
    }

    return firstValueFrom(
      this.http.post<BarcodeResponse>('/lucisapp-api/barcode.php', { id_scheda: user.id, barcode }),
    );
  }

  history(): Promise<{ scansioni: ScanHistoryEntry[] }> {
    return firstValueFrom(this.http.get<{ scansioni: ScanHistoryEntry[] }>('/lucisapp-api/scansioni.php'));
  }

  answerQuestion(barcode: string, risposta: 'SI' | 'NO'): Promise<unknown> {
    return firstValueFrom(this.http.post('/lucisapp-api/risposta.php', { barcode, risposta }));
  }

  solveEnigma(barcode: string, risposta: string): Promise<EnigmaResponse> {
    return firstValueFrom(this.http.post<EnigmaResponse>('/lucisapp-api/scansioni.php', { barcode, risposta }));
  }
}
