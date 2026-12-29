import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal, viewChild } from '@angular/core';
import type { ElementRef, OnDestroy } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonInput,
  IonMenuButton,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import jsQR from 'jsqr';

import { AuthService } from '../auth.service';
import { BarcodeService } from '../barcode.service';
import type { BarcodeResponse, ScanHistoryEntry } from '../barcode.service';

import { ENIGMA_ATTEMPTS_STORAGE_KEY, EnigmaAttemptsService } from './enigma-attempts.service';
import type { EnigmaAttemptState } from './enigma-attempts.service';

@Component({
  selector: 'app-tab2',
  templateUrl: './tab2.page.html',
  styleUrls: ['./tab2.page.scss'],
  host: {
    '(window:storage)': 'onStorageChange($event)',
    '(document:visibilitychange)': 'onVisibilityChange()',
  },
  imports: [
    DatePipe,
    ReactiveFormsModule,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonInput,
    IonMenuButton,
    IonModal,
    IonTitle,
    IonToolbar,
  ],
})
export class Tab2Page implements OnDestroy {
  private readonly barcodeService = inject(BarcodeService);
  private readonly auth = inject(AuthService);
  private readonly enigmaAttempts = inject(EnigmaAttemptsService);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private stream?: MediaStream;
  private frame?: number;
  private lastScanTime = 0;
  private generation = 0;
  private historyRequest = 0;
  private currentBarcode = '';
  private currentSheetId = '';
  private attemptsTimer?: ReturnType<typeof setTimeout>;
  private pendingAttemptUpdate?: { sheetId: string; barcode: string; correct: boolean; prize: string | null };

  protected readonly scanning = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly history = signal<ScanHistoryEntry[]>([]);
  protected readonly object = signal<BarcodeResponse | null>(null);
  protected readonly modalOpen = signal(false);
  protected readonly answer = signal<'SI' | 'NO' | null>(null);
  protected readonly attempts = signal(0);
  protected readonly blockedUntil = signal<number | null>(null);
  protected readonly attemptsReady = signal(false);
  protected readonly attemptsError = signal('');
  protected readonly solved = signal(false);
  protected readonly prize = signal<string | null>(null);
  protected readonly enigmaAnswer = new FormControl('', { nonNullable: true, validators: [Validators.required] });

  ionViewWillEnter(): void {
    try {
      this.enigmaAttempts.cleanup();
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
    void this.loadHistory();
  }

  ionViewWillLeave(): void {
    this.generation++;
    this.historyRequest++;
    this.stopScan();
    this.loading.set(false);
    this.modalOpen.set(false);
    this.object.set(null);
    this.currentSheetId = '';
    this.currentBarcode = '';
    clearTimeout(this.attemptsTimer);
    this.attemptsReady.set(false);
    this.history.set([]);
    this.error.set('');
  }

  ngOnDestroy(): void {
    this.ionViewWillLeave();
  }

  protected async startScan(): Promise<void> {
    if (this.scanning() || this.loading()) return;
    this.error.set('');
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('Fotocamera non disponibile. Usa HTTPS o localhost e verifica i permessi.');
      return;
    }
    const video = this.video()?.nativeElement;
    if (!video || !this.canvas()) {
      this.error.set('Fotocamera non pronta. Riprova.');
      return;
    }

    const generation = ++this.generation;
    this.scanning.set(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (generation !== this.generation || !this.scanning()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();
      if (generation !== this.generation || !this.scanning()) return;
      this.lastScanTime = 0;
      this.scheduleScan(generation);
    } catch (error) {
      if (generation !== this.generation) return;
      console.error('Impossibile avviare la fotocamera', error);
      this.stopScan();
      this.error.set('Impossibile avviare la fotocamera. Controlla i permessi e riprova.');
    }
  }

  protected stopScan(): void {
    this.generation++;
    this.scanning.set(false);
    if (this.frame !== undefined) {
      cancelAnimationFrame(this.frame);
      this.frame = undefined;
    }
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    const video = this.video()?.nativeElement;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }

  private scheduleScan(generation: number): void {
    if (!this.scanning() || generation !== this.generation) return;
    this.frame = requestAnimationFrame((timestamp) => this.readFrame(timestamp, generation));
  }

  private readFrame(timestamp: number, generation: number): void {
    if (!this.scanning() || generation !== this.generation) return;
    const video = this.video()?.nativeElement;
    const canvas = this.canvas()?.nativeElement;
    if (!video || !canvas) {
      this.stopScan();
      this.error.set('Fotocamera non pronta. Riprova.');
      return;
    }
    if (timestamp - this.lastScanTime < 100 || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      this.scheduleScan(generation);
      return;
    }
    this.lastScanTime = timestamp;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      this.stopScan();
      this.error.set('Impossibile leggere le immagini della fotocamera.');
      return;
    }
    let code: ReturnType<typeof jsQR>;
    try {
      canvas.width = 640;
      canvas.height = Math.round((video.videoHeight * canvas.width) / video.videoWidth);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
    } catch (error) {
      console.error('Impossibile leggere il codice QR', error);
      this.stopScan();
      this.error.set('Impossibile leggere le immagini della fotocamera.');
      return;
    }
    if (!code) {
      this.scheduleScan(generation);
      return;
    }
    const value = code.data.trim();
    const barcode = /^[0-9]+$/.test(value) ? (value.length <= 25 ? value : undefined) : value.match(/[0-9]{12}$/)?.[0];
    if (!barcode) {
      this.error.set('Codice QR non valido: serve un barcode numerico.');
      this.scheduleScan(generation);
      return;
    }
    this.stopScan();
    void this.loadObject(barcode);
  }

  protected async loadObject(barcode: string): Promise<void> {
    const generation = this.generation;
    const requestedSheetId = this.auth.user()?.id;
    this.loading.set(true);
    this.error.set('');
    try {
      const object = await this.barcodeService.scan(barcode);
      if (generation !== this.generation) return;
      const sheetId = this.auth.user()?.id;
      if (!sheetId || (requestedSheetId && requestedSheetId !== sheetId)) {
        this.error.set('Sessione scaduta. Effettua nuovamente il login.');
        return;
      }
      this.currentBarcode = barcode;
      this.currentSheetId = sheetId;
      this.object.set(object);
      this.answer.set(null);
      this.attempts.set(0);
      this.blockedUntil.set(null);
      this.attemptsReady.set(false);
      this.attemptsError.set('');
      clearTimeout(this.attemptsTimer);
      this.solved.set(object.enigma_risolto === true);
      this.prize.set(object.enigma_risolto ? (object.premio_enigma ?? null) : null);
      this.enigmaAnswer.reset();
      this.modalOpen.set(true);
      if (object.enigma && !this.solved()) this.refreshAttempts();
      void this.loadHistory();
    } catch (error) {
      if (generation === this.generation) this.error.set(this.errorMessage(error));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  private async loadHistory(): Promise<void> {
    const request = ++this.historyRequest;
    try {
      const response = await this.barcodeService.history();
      if (request === this.historyRequest) this.history.set(response.scansioni);
    } catch (error) {
      if (request === this.historyRequest) this.error.set(this.errorMessage(error));
    }
  }

  // La risposta viene mostrata solo dopo che il messaggio alla Narrazione è stato registrato.
  protected async chooseAnswer(answer: 'SI' | 'NO'): Promise<void> {
    if (this.loading() || this.answer()) return;
    const generation = this.generation;
    this.loading.set(true);
    this.error.set('');
    try {
      await this.barcodeService.answerQuestion(this.currentBarcode, answer);
      if (generation === this.generation) this.answer.set(answer);
    } catch (error) {
      if (generation === this.generation) this.error.set(this.errorMessage(error));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  protected async submitEnigma(): Promise<void> {
    if (this.loading() || this.solved() || !this.enigmaAnswer.value.trim() || !this.refreshAttempts()) return;
    if (this.solved() || this.blockedUntil() !== null) return;
    const generation = this.generation;
    const sheetId = this.currentSheetId;
    const barcode = this.currentBarcode;
    const answer = this.enigmaAnswer.value;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.barcodeService.solveEnigma(barcode, answer);
      this.pendingAttemptUpdate = { sheetId, barcode, correct: result.corretta, prize: result.premio ?? null };
      try {
        this.flushPendingAttemptUpdate();
      } catch (error) {
        if (generation === this.generation && this.auth.user()?.id === sheetId) {
          this.attemptsReady.set(false);
          this.attemptsError.set(this.errorMessage(error));
        } else {
          console.error('Impossibile aggiornare i tentativi dell’enigma', error);
        }
        return;
      }
      if (generation !== this.generation || this.auth.user()?.id !== sheetId) return;
      if (result.corretta) {
        this.applyAttemptState({ attempts: 0, blockedUntil: null, nextUpdate: null });
        this.solved.set(true);
        this.prize.set(result.premio ?? null);
        void this.loadHistory();
      } else {
        this.refreshAttempts();
      }
    } catch (error) {
      if (generation === this.generation && this.auth.user()?.id === sheetId) {
        this.error.set(this.errorMessage(error));
      } else {
        console.error('Impossibile inviare la risposta all’enigma', error);
      }
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  protected closeModal(): void {
    this.modalOpen.set(false);
    this.error.set('');
  }

  protected refreshAttempts(): boolean {
    const sheetId = this.currentSheetId;
    if (!sheetId || this.auth.user()?.id !== sheetId) {
      this.attemptsReady.set(false);
      this.attemptsError.set('Sessione scaduta. Effettua nuovamente il login.');
      return false;
    }
    try {
      const recovered = this.flushPendingAttemptUpdate();
      this.applyAttemptState(this.enigmaAttempts.read(sheetId, this.currentBarcode));
      this.attemptsError.set('');
      if (recovered?.correct && recovered.sheetId === sheetId && recovered.barcode === this.currentBarcode) {
        this.solved.set(true);
        this.prize.set(recovered.prize);
        void this.loadHistory();
      }
      return true;
    } catch (error) {
      clearTimeout(this.attemptsTimer);
      this.attemptsReady.set(false);
      this.attemptsError.set(this.errorMessage(error));
      return false;
    }
  }

  private flushPendingAttemptUpdate(): typeof this.pendingAttemptUpdate {
    const pending = this.pendingAttemptUpdate;
    if (!pending) return undefined;
    if (pending.correct) this.enigmaAttempts.clear(pending.sheetId, pending.barcode);
    else this.enigmaAttempts.recordFailure(pending.sheetId, pending.barcode);
    this.pendingAttemptUpdate = undefined;
    return pending;
  }

  protected onStorageChange(event: StorageEvent): void {
    if (this.object()?.enigma && !this.solved() && (event.key === ENIGMA_ATTEMPTS_STORAGE_KEY || event.key === null)) {
      this.refreshAttempts();
    }
  }

  protected onVisibilityChange(): void {
    if (!document.hidden && this.object()?.enigma && !this.solved()) this.refreshAttempts();
  }

  private applyAttemptState(state: EnigmaAttemptState): void {
    clearTimeout(this.attemptsTimer);
    this.attempts.set(state.attempts);
    this.blockedUntil.set(state.blockedUntil);
    this.attemptsReady.set(true);
    if (state.nextUpdate !== null) {
      this.attemptsTimer = setTimeout(() => this.refreshAttempts(), Math.max(0, state.nextUpdate - Date.now()));
    }
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) return 'Sessione scaduta. Effettua nuovamente il login.';
      if (error.status === 403 && error.error?.code === 'EVENTO_ONHOLD') return 'Evento non attivo.';
      if (error.status === 0) return 'Errore di rete. Controlla la connessione e riprova.';
      return 'Servizio non disponibile. Riprova più tardi.';
    }
    return error instanceof Error ? error.message : 'Si è verificato un errore.';
  }
}
