import { DOCUMENT } from '@angular/common';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import type { VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { UpdateService } from './update.service';

describe('UpdateService', () => {
  const versionUpdates = new Subject<VersionEvent>();
  const unrecoverable = new Subject<{ reason: string }>();
  const stable = new Subject<boolean>();
  const reload = vi.fn();
  const checkForUpdate = vi.fn().mockResolvedValue(false);

  function createService(enabled = true) {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SwUpdate,
          useValue: { isEnabled: enabled, versionUpdates, unrecoverable, checkForUpdate },
        },
        { provide: ApplicationRef, useValue: { isStable: stable } },
        { provide: DOCUMENT, useValue: { defaultView: { location: { reload } } } },
      ],
    });
    TestBed.inject(UpdateService);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    reload.mockClear();
    checkForUpdate.mockReset().mockResolvedValue(false);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('reloads only when a new version is ready', () => {
    createService();
    versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'new' } });
    expect(reload).not.toHaveBeenCalled();

    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'old' },
      latestVersion: { hash: 'new' },
    });
    expect(reload).toHaveBeenCalledOnce();
  });

  it('checks hourly after the app becomes stable', () => {
    createService();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(checkForUpdate).not.toHaveBeenCalled();

    stable.next(true);
    vi.advanceTimersByTime(2 * 60 * 60 * 1000);
    expect(checkForUpdate).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the service worker is disabled', () => {
    createService(false);
    stable.next(true);
    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'old' },
      latestVersion: { hash: 'new' },
    });
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(reload).not.toHaveBeenCalled();
    expect(checkForUpdate).not.toHaveBeenCalled();
  });

  it('reports update check failures', async () => {
    const error = new Error('offline');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    checkForUpdate.mockRejectedValueOnce(error);
    createService();
    stable.next(true);

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(log).toHaveBeenCalledWith('Controllo aggiornamenti non riuscito:', error);
    log.mockRestore();
  });
});
