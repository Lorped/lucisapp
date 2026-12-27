import { Injectable } from '@angular/core';

export const ENIGMA_ATTEMPTS_STORAGE_KEY = 'lucisapp.enigma-attempts';
const HOUR = 60 * 60 * 1000;
const MAX_ATTEMPTS = 10;

interface StoredAttempts {
  timestamps: number[];
  blockedUntil: number | null;
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export interface EnigmaAttemptState {
  attempts: number;
  blockedUntil: number | null;
  nextUpdate: number | null;
}

@Injectable({ providedIn: 'root' })
export class EnigmaAttemptsService {
  cleanup(): void {
    this.load(Date.now());
  }

  read(sheetId: string, barcode: string): EnigmaAttemptState {
    const now = Date.now();
    const records = this.load(now);
    return this.state(records[this.key(sheetId, barcode)]);
  }

  recordFailure(sheetId: string, barcode: string): EnigmaAttemptState {
    const now = Date.now();
    const records = this.load(now);
    const key = this.key(sheetId, barcode);
    const entry = records[key] ?? { timestamps: [], blockedUntil: null };
    if (entry.blockedUntil !== null) return this.state(entry);

    entry.timestamps.push(now);
    if (entry.timestamps.length >= MAX_ATTEMPTS) entry.blockedUntil = now + HOUR;
    records[key] = entry;
    this.save(records);
    return this.state(entry);
  }

  clear(sheetId: string, barcode: string): void {
    const records = this.load(Date.now());
    const key = this.key(sheetId, barcode);
    if (Object.hasOwn(records, key)) {
      delete records[key];
      this.save(records);
    }
  }

  private key(sheetId: string, barcode: string): string {
    const key = `${sheetId}:${barcode}`;
    if (!/^[1-9][0-9]{0,19}:[0-9]{1,25}$/.test(key)) {
      throw new Error('Impossibile identificare i tentativi dell’enigma.');
    }
    return key;
  }

  private state(entry: StoredAttempts | undefined): EnigmaAttemptState {
    if (!entry) return { attempts: 0, blockedUntil: null, nextUpdate: null };
    const expirations = entry.timestamps.map((timestamp) => timestamp + HOUR);
    if (entry.blockedUntil !== null) expirations.push(entry.blockedUntil);
    return {
      attempts: entry.timestamps.length,
      blockedUntil: entry.blockedUntil,
      nextUpdate: expirations.length ? Math.min(...expirations) : null,
    };
  }

  private load(now: number): Record<string, StoredAttempts> {
    let raw: string | null;
    try {
      raw = localStorage.getItem(ENIGMA_ATTEMPTS_STORAGE_KEY);
    } catch (error) {
      console.error('Impossibile leggere i tentativi degli enigmi', error);
      throw new Error('Impossibile accedere ai tentativi salvati sul dispositivo.', { cause: error });
    }
    if (raw === null) return {};

    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch (error) {
      console.error('Tentativi degli enigmi non validi', error);
      throw new Error('I tentativi salvati sul dispositivo non sono validi.', { cause: error });
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('I tentativi salvati sul dispositivo non sono validi.');
    }

    const records: Record<string, StoredAttempts> = {};
    let changed = false;
    for (const [key, record] of Object.entries(value)) {
      if (
        !/^[1-9][0-9]{0,19}:[0-9]{1,25}$/.test(key) ||
        !record ||
        typeof record !== 'object' ||
        Array.isArray(record) ||
        !('timestamps' in record) ||
        !('blockedUntil' in record)
      ) {
        throw new Error('I tentativi salvati sul dispositivo non sono validi.');
      }
      const { timestamps, blockedUntil } = record;
      if (
        !Array.isArray(timestamps) ||
        timestamps.length > MAX_ATTEMPTS ||
        !timestamps.every(isTimestamp) ||
        (blockedUntil !== null && !isTimestamp(blockedUntil))
      ) {
        throw new Error('I tentativi salvati sul dispositivo non sono validi.');
      }
      const recent: number[] = timestamps.filter((timestamp: number) => timestamp > now - HOUR);
      const activeBlock = blockedUntil !== null && blockedUntil > now ? blockedUntil : null;
      if (recent.length !== timestamps.length || activeBlock !== blockedUntil) changed = true;
      if (recent.length || activeBlock !== null) {
        records[key] = { timestamps: recent, blockedUntil: activeBlock };
      } else {
        changed = true;
      }
    }
    if (changed) this.save(records);
    return records;
  }

  private save(records: Record<string, StoredAttempts>): void {
    try {
      if (Object.keys(records).length) localStorage.setItem(ENIGMA_ATTEMPTS_STORAGE_KEY, JSON.stringify(records));
      else localStorage.removeItem(ENIGMA_ATTEMPTS_STORAGE_KEY);
    } catch (error) {
      console.error('Impossibile salvare i tentativi degli enigmi', error);
      throw new Error('Impossibile salvare i tentativi sul dispositivo.', { cause: error });
    }
  }
}
