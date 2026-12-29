import { DOCUMENT } from '@angular/common';
import { ApplicationRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { filter, interval, switchMap, take } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class UpdateService {
  private readonly updates = inject(SwUpdate);
  private readonly app = inject(ApplicationRef);
  private readonly document = inject(DOCUMENT);

  constructor() {
    if (!this.updates.isEnabled) {
      return;
    }

    this.updates.versionUpdates.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.document.defaultView?.location.reload();
      } else if (event.type === 'VERSION_INSTALLATION_FAILED') {
        console.error('Download della nuova versione non riuscito:', event.error);
      }
    });

    this.updates.unrecoverable.pipe(takeUntilDestroyed()).subscribe((event) => {
      console.error('Service worker in stato non recuperabile:', event.reason);
    });

    this.app.isStable
      .pipe(
        filter((stable) => stable),
        take(1),
        switchMap(() => interval(60 * 60 * 1000)),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        void this.updates.checkForUpdate().catch((error: unknown) => {
          console.error('Controllo aggiornamenti non riuscito:', error);
        });
      });
  }
}
