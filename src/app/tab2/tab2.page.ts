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

import { BarcodeService } from '../barcode.service';
import type { BarcodeResponse, ScanHistoryEntry } from '../barcode.service';

@Component({
  selector: 'app-tab2',
  templateUrl: './tab2.page.html',
  styleUrls: ['./tab2.page.scss'],
  imports: [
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
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private stream?: MediaStream;
  private frame?: number;
  private lastScanTime = 0;
  private generation = 0;
  private historyRequest = 0;
  private currentBarcode = '';

  protected readonly scanning = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly history = signal<ScanHistoryEntry[]>([]);
  protected readonly object = signal<BarcodeResponse | null>(null);
  protected readonly modalOpen = signal(false);
  protected readonly answer = signal<'SI' | 'NO' | null>(null);
  protected readonly attempts = signal(0);
  protected readonly solved = signal(false);
  protected readonly prize = signal<string | null>(null);
  protected readonly enigmaAnswer = new FormControl('', { nonNullable: true, validators: [Validators.required] });

  ionViewWillEnter(): void {
    void this.loadHistory();
  }

  ionViewWillLeave(): void {
    this.generation++;
    this.historyRequest++;
    this.stopScan();
    this.loading.set(false);
    this.modalOpen.set(false);
    this.object.set(null);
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

  private async loadObject(barcode: string): Promise<void> {
    const generation = this.generation;
    this.loading.set(true);
    this.error.set('');
    try {
      const object = await this.barcodeService.scan(barcode);
      if (generation !== this.generation) return;
      this.currentBarcode = barcode;
      this.object.set(object);
      this.answer.set(null);
      this.attempts.set(0);
      this.solved.set(false);
      this.prize.set(null);
      this.enigmaAnswer.reset();
      this.modalOpen.set(true);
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

  protected chooseAnswer(answer: 'SI' | 'NO'): void {
    if (!this.answer()) this.answer.set(answer);
  }

  protected async submitEnigma(): Promise<void> {
    if (this.loading() || this.solved() || !this.enigmaAnswer.value.trim()) return;
    const generation = this.generation;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.barcodeService.solveEnigma(this.currentBarcode, this.enigmaAnswer.value);
      if (generation !== this.generation) return;
      if (result.corretta) {
        this.solved.set(true);
        this.prize.set(result.premio ?? null);
        void this.loadHistory();
      } else {
        this.attempts.update((value) => value + 1);
        if (this.attempts() >= 10) {
          this.modalOpen.set(false);
          this.error.set('Tentativi esauriti per questo enigma.');
        }
      }
    } catch (error) {
      if (generation === this.generation) this.error.set(this.errorMessage(error));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  protected closeModal(): void {
    this.modalOpen.set(false);
    this.error.set('');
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
