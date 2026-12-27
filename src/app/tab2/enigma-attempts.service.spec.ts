import { vi } from 'vitest';

import { ENIGMA_ATTEMPTS_STORAGE_KEY, EnigmaAttemptsService } from './enigma-attempts.service';

describe('EnigmaAttemptsService', () => {
  const hour = 60 * 60 * 1000;
  const start = Date.UTC(2026, 0, 1);
  let service: EnigmaAttemptsService;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(start);
    service = new EnigmaAttemptsService();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('persists and isolates attempts by sheet and barcode, and clears only the solved enigma', () => {
    service.recordFailure('1', '001');
    service.recordFailure('1', '001');
    service.recordFailure('1', '002');
    service.recordFailure('2', '001');

    const restored = new EnigmaAttemptsService();
    expect(restored.read('1', '001').attempts).toBe(2);
    expect(restored.read('1', '002').attempts).toBe(1);
    expect(restored.read('2', '001').attempts).toBe(1);
    restored.clear('1', '001');
    expect(restored.read('1', '001').attempts).toBe(0);
    expect(restored.read('1', '002').attempts).toBe(1);
    expect(restored.read('2', '001').attempts).toBe(1);
  });

  it('expires individual attempts and keeps a ten-failure block for a full hour', () => {
    service.recordFailure('1', '001');
    vi.setSystemTime(start + 10 * 60 * 1000);
    for (let i = 0; i < 9; i++) service.recordFailure('1', '001');
    const deadline = start + 10 * 60 * 1000 + hour;
    expect(service.read('1', '001')).toEqual({ attempts: 10, blockedUntil: deadline, nextUpdate: start + hour });

    vi.setSystemTime(start + hour);
    expect(service.read('1', '001')).toEqual({ attempts: 9, blockedUntil: deadline, nextUpdate: deadline });
    expect(service.recordFailure('1', '001').attempts).toBe(9);
    vi.setSystemTime(deadline);
    expect(service.read('1', '001')).toEqual({ attempts: 0, blockedUntil: null, nextUpdate: null });
    expect(localStorage.getItem(ENIGMA_ATTEMPTS_STORAGE_KEY)).toBeNull();
  });

  it('removes expired partial attempts without affecting recent ones', () => {
    service.recordFailure('1', '001');
    vi.setSystemTime(start + 1);
    service.recordFailure('1', '001');
    service.recordFailure('2', '002');
    vi.setSystemTime(start + hour);
    service.cleanup();
    expect(service.read('1', '001').attempts).toBe(1);
    expect(service.read('2', '002').attempts).toBe(1);
    vi.setSystemTime(start + hour + 1);
    service.cleanup();
    expect(localStorage.getItem(ENIGMA_ATTEMPTS_STORAGE_KEY)).toBeNull();
  });

  it('reports corrupt data and storage failures instead of allowing an attempt', () => {
    localStorage.setItem(ENIGMA_ATTEMPTS_STORAGE_KEY, '{"1:001":{"timestamps":["bad"],"blockedUntil":null}}');
    expect(() => service.read('1', '001')).toThrow('non sono validi');
    localStorage.clear();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage unavailable');
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => service.recordFailure('1', '001')).toThrow('Impossibile salvare');
  });
});
