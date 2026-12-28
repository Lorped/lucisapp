import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    releaseCamera?: () => void;
    restoreStorageWrite?: () => void;
    testStream?: MediaStream;
  }
}

const qr = [
  '0000000000000000000000000',
  '0000000000000000000000000',
  '0011111110110010111111100',
  '0010000010010010100000100',
  '0010111010101010101110100',
  '0010111010100100101110100',
  '0010111010111000101110100',
  '0010000010000000100000100',
  '0011111110101010111111100',
  '0000000000011000000000000',
  '0011110010101001001110100',
  '0000100001111010010010000',
  '0010110011111011111000100',
  '0001011001011011000111000',
  '0001010110000101001000000',
  '0000000000101001000010100',
  '0011111110000001101101000',
  '0010000010001111110101100',
  '0010111010011100100100100',
  '0010111010111001001011000',
  '0010111010111101000010000',
  '0010000010111110110011100',
  '0011111110101110011001000',
  '0000000000000000000000000',
  '0000000000000000000000000',
];

test('il completamento del gruppo appare una sola volta nella scansione e rimane nello storico', async ({ page }) => {
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  const completion = { motivo: 'Il tesoro', descrizione: 'Il tesoro è completo' };
  let scans = 0;
  await page.route('**/lucisapp-api/barcode.php', async (route) => {
    scans++;
    await route.fulfill({
      json: {
        nomeoggetto: 'Ultimo frammento',
        descrizione: 'Un frammento',
        esito: scans === 1 ? [completion] : [],
      },
    });
  });
  await page.route('**/lucisapp-api/scansioni.php', async (route) =>
    route.fulfill({
      json: {
        scansioni:
          scans === 0
            ? []
            : [
                {
                  nomeoggetto: 'Ultimo frammento',
                  descrizione: 'Un frammento',
                  data_scansione: '2026-12-28 12:00:00',
                  esito: [completion],
                  enigma_risolto: false,
                  premio_enigma: null,
                },
              ],
      },
    }),
  );

  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Test scansione' }).click();
  const modal = page.locator('ion-modal');
  await expect(modal.getByText('Il tesoro è completo')).toBeVisible();
  await modal.getByRole('button', { name: 'Indietro' }).click();
  const history = page.locator('app-tab2 ion-content > ion-card');
  await expect(history).toContainText('Il tesoro');
  await expect(history).toContainText('Il tesoro è completo');
  await page.getByRole('button', { name: 'Test scansione' }).click();
  await expect(modal.getByText('Un frammento')).toBeVisible();
  await expect(modal.getByText('Il tesoro è completo')).toHaveCount(0);
  await modal.getByRole('button', { name: 'Indietro' }).click();
  await expect(history).toContainText('Il tesoro è completo');
});

test('test scansione apre il modal e consente di risolvere un enigma', async ({ page }) => {
  const barcode = '985687765562';
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  await page.route('**/lucisapp-api/barcode.php', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ id_scheda: '1', barcode });
    await route.fulfill({
      json: {
        nomeoggetto: 'Baule',
        descrizione: 'Un baule chiuso',
        domanda: 'Vuoi aprirlo?',
        r1: 'Lo apri',
        enigma: 'Parola segreta?',
      },
    });
  });
  await page.route('**/lucisapp-api/scansioni.php', async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({ barcode, risposta: 'luce' });
      await route.fulfill({ json: { corretta: true, premio: 'Una gemma' } });
      return;
    }
    await route.fulfill({ json: { scansioni: [] } });
  });

  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Test scansione' }).click();
  const modal = page.locator('ion-modal');
  await expect(modal.getByText('Un baule chiuso')).toBeVisible();
  await modal.getByRole('button', { name: 'Sì', exact: true }).click();
  await expect(modal.getByText('Lo apri')).toBeVisible();
  await modal.getByLabel('Risposta all’enigma').fill('luce');
  await modal.getByRole('button', { name: /Invia/ }).click();
  await expect(modal.getByText('Una gemma')).toBeVisible();
});

test('scansiona un QR, mostra domanda e salva la soluzione nello storico', async ({ page }) => {
  await page.addInitScript((matrix) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = matrix.length * 16;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas non disponibile');
    const draw = () => {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#000';
      matrix.forEach((row, y) => {
        [...row].forEach((pixel, x) => {
          if (pixel === '1') context.fillRect(x * 16, y * 16, 16, 16);
        });
      });
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          const stream = canvas.captureStream(10);
          window.testStream = stream;
          draw();
          setTimeout(draw, 100);
          return stream;
        },
      },
      configurable: true,
    });
  }, qr);

  const user = { id: '1', userid: 'utente', eventId: 1 };
  await page.route('**/lucisapp-api/auth.php*', async (route) => route.fulfill({ json: { user } }));
  let scanned = false;
  let solved = false;
  await page.route('**/lucisapp-api/barcode.php', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ id_scheda: '1', barcode: '000123456789' });
    scanned = true;
    await route.fulfill({
      json: {
        nomeoggetto: 'Baule',
        descrizione: 'Un baule chiuso',
        esito: [{ motivo: 'Forza', descrizione: 'Puoi aprirlo' }],
        domanda: 'Vuoi aprirlo?',
        r1: 'Lo apri',
        r2: 'Resta chiuso',
        enigma: 'Parola segreta?',
        soluzione: 'luce',
        premio: 'Una gemma',
        enigma_risolto: solved,
        premio_enigma: solved ? 'Una gemma' : null,
      },
    });
  });
  await page.route('**/lucisapp-api/scansioni.php', async (route) => {
    if (route.request().method() === 'POST') {
      const { barcode, risposta } = route.request().postDataJSON();
      expect(barcode).toBe('000123456789');
      const correct = risposta.trim().toLowerCase() === 'luce';
      if (correct) solved = true;
      await route.fulfill({ json: correct ? { corretta: true, premio: 'Una gemma' } : { corretta: false } });
      return;
    }
    await route.fulfill({
      json: {
        scansioni: scanned
          ? [
              {
                nomeoggetto: 'Baule',
                descrizione: 'Un baule chiuso',
                data_scansione: '2026-12-26 12:00:00',
                esito: [{ motivo: 'Forza', descrizione: 'Puoi aprirlo' }],
                enigma_risolto: solved,
                premio_enigma: solved ? 'Una gemma' : null,
              },
            ]
          : [],
      },
    });
  });

  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Nuova scansione' }).click();
  const modal = page.locator('ion-modal');
  await expect(modal.getByText('Un baule chiuso')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.testStream?.getTracks()[0].readyState)).toBe('ended');
  await expect(modal.getByText('Puoi aprirlo')).toBeVisible();
  await modal.getByRole('button', { name: 'Sì', exact: true }).click();
  await expect(modal.getByText('Lo apri')).toBeVisible();
  await modal.getByLabel('Risposta all’enigma').fill('sbagliata');
  await modal.getByRole('button', { name: /Invia/ }).click();
  await expect(modal.getByText('Risposta errata')).toBeVisible();
  await modal.getByLabel('Risposta all’enigma').fill(' LUCE ');
  await modal.getByRole('button', { name: /Riprova/ }).click();
  await expect(modal.getByText('Una gemma')).toBeVisible();
  await expect(modal.getByText('Soluzione: luce')).toBeVisible();
  await expect(modal.getByText('Parola segreta?')).toHaveCount(0);
  await expect(modal.getByLabel('Risposta all’enigma')).toHaveCount(0);
  await modal.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.locator('app-tab2 ion-card').filter({ hasText: 'Enigma risolto' })).toContainText('Una gemma');
  await page.reload();
  await expect(page.locator('app-tab2 ion-card').filter({ hasText: 'Enigma risolto' })).toContainText('Una gemma');
  await page.getByRole('button', { name: 'Nuova scansione' }).click();
  await expect(modal.getByText('Vuoi aprirlo?')).toBeVisible();
  await modal.getByRole('button', { name: 'No', exact: true }).click();
  await expect(modal.getByText('Resta chiuso')).toBeVisible();
  await expect(modal.getByText('Enigma risolto')).toBeVisible();
  await expect(modal.getByText('Soluzione: luce')).toBeVisible();
  await expect(modal.getByText('Una gemma')).toBeVisible();
  await expect(modal.getByText('Parola segreta?')).toHaveCount(0);
  await expect(modal.getByLabel('Risposta all’enigma')).toHaveCount(0);
});

test('mostra un enigma già risolto anche senza premio e con un blocco locale precedente', async ({ page }) => {
  await page.addInitScript(() => {
    const now = Date.now();
    localStorage.setItem(
      'lucisapp.enigma-attempts',
      JSON.stringify({
        '1:985687765562': { timestamps: Array(10).fill(now), blockedUntil: now + 60 * 60 * 1000 },
      }),
    );
  });
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  await page.route('**/lucisapp-api/barcode.php', async (route) =>
    route.fulfill({
      json: {
        nomeoggetto: 'Baule',
        descrizione: 'Descrizione',
        enigma: 'Enigma?',
        soluzione: 'luce',
        enigma_risolto: true,
        premio_enigma: null,
      },
    }),
  );
  let submissions = 0;
  await page.route('**/lucisapp-api/scansioni.php', async (route) => {
    if (route.request().method() === 'POST') submissions++;
    await route.fulfill({ json: { scansioni: [] } });
  });
  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Test scansione' }).click();
  const modal = page.locator('ion-modal');
  await expect(modal.getByText('Enigma risolto')).toBeVisible();
  await expect(modal.getByText('Soluzione: luce')).toBeVisible();
  await expect(modal.getByText('Enigma?', { exact: true })).toHaveCount(0);
  await expect(modal.getByText('Tentativi esauriti.', { exact: false })).toHaveCount(0);
  await expect(modal.getByLabel('Risposta all’enigma')).toHaveCount(0);
  expect(submissions).toBe(0);
});

test('mantiene i tentativi dopo la nuova scansione e blocca se lo storage non è leggibile', async ({ page }) => {
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  await page.route('**/lucisapp-api/barcode.php', async (route) =>
    route.fulfill({ json: { nomeoggetto: 'Baule', descrizione: 'Descrizione', enigma: 'Enigma?' } }),
  );
  await page.route('**/lucisapp-api/scansioni.php', async (route) =>
    route.fulfill({ json: route.request().method() === 'POST' ? { corretta: false } : { scansioni: [] } }),
  );
  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Test scansione' }).click();
  const modal = page.locator('ion-modal');
  await modal.getByLabel('Risposta all’enigma').fill('errata');
  await modal.getByRole('button', { name: /Invia/ }).click();
  await expect(modal.getByRole('button', { name: 'Riprova [1/10]' })).toBeVisible();
  await modal.getByRole('button', { name: 'Indietro' }).click();
  await page.getByRole('button', { name: 'Test scansione' }).click();
  await expect(modal.getByText('Risposta errata')).toBeVisible();
  await modal.getByLabel('Risposta all’enigma').fill('errata');
  await expect(modal.getByRole('button', { name: 'Riprova [1/10]' })).toBeVisible();
  for (let attempt = 1; attempt < 10; attempt++) {
    await modal.getByRole('button', { name: `Riprova [${attempt}/10]` }).click();
  }
  await expect(modal.getByText('Tentativi esauriti.', { exact: false })).toBeVisible();
  await modal.getByRole('button', { name: 'Indietro' }).click();
  await page.getByRole('button', { name: 'Test scansione' }).click();
  await expect(modal.getByText('Tentativi esauriti.', { exact: false })).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem('lucisapp.enigma-attempts', 'invalid');
    window.dispatchEvent(new StorageEvent('storage', { key: 'lucisapp.enigma-attempts' }));
  });
  await expect(modal.getByRole('alert')).toContainText('non sono validi');
  await expect(modal.getByLabel('Risposta all’enigma')).toHaveAttribute('readonly');
  await expect(modal.getByRole('button', { name: 'Riprova controllo' })).toBeVisible();
});

test('registra la risposta errata anche se si lascia la pagina prima della risposta', async ({ page }) => {
  let releaseResponse: (() => void) | undefined;
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  await page.route('**/lucisapp-api/barcode.php', async (route) =>
    route.fulfill({ json: { nomeoggetto: 'Baule', descrizione: 'Descrizione', enigma: 'Enigma?' } }),
  );
  await page.route('**/lucisapp-api/scansioni.php', async (route) => {
    if (route.request().method() === 'POST') {
      await new Promise<void>((resolve) => {
        releaseResponse = resolve;
      });
      await route.fulfill({ json: { corretta: false } });
    } else {
      await route.fulfill({ json: { scansioni: [] } });
    }
  });
  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Test scansione' }).click();
  const modal = page.locator('ion-modal');
  await modal.getByLabel('Risposta all’enigma').fill('errata');
  await modal.getByRole('button', { name: /Invia/ }).click();
  await expect.poll(() => !!releaseResponse).toBe(true);
  await modal.getByRole('button', { name: 'Indietro' }).click();
  await page.getByRole('tab', { name: 'Scheda' }).click();
  if (!releaseResponse) throw new Error('Risposta non disponibile');
  releaseResponse();
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('lucisapp.enigma-attempts') ?? '{}')['1:985687765562']?.timestamps.length,
      ),
    )
    .toBe(1);
});

test('recupera un tentativo non salvato quando lo storage torna disponibile', async ({ page }) => {
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  await page.route('**/lucisapp-api/barcode.php', async (route) =>
    route.fulfill({ json: { nomeoggetto: 'Baule', descrizione: 'Descrizione', enigma: 'Enigma?' } }),
  );
  await page.route('**/lucisapp-api/scansioni.php', async (route) =>
    route.fulfill({ json: route.request().method() === 'POST' ? { corretta: false } : { scansioni: [] } }),
  );
  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Test scansione' }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'lucisapp.enigma-attempts') throw new Error('Storage unavailable');
      return original.call(this, key, value);
    };
    window.restoreStorageWrite = () => {
      Storage.prototype.setItem = original;
    };
  });
  const modal = page.locator('ion-modal');
  await modal.getByLabel('Risposta all’enigma').fill('errata');
  await modal.getByRole('button', { name: /Invia/ }).click();
  await expect(modal.getByRole('alert')).toContainText('Impossibile salvare');
  await expect(modal.getByLabel('Risposta all’enigma')).toHaveAttribute('readonly');
  await page.evaluate(() => window.restoreStorageWrite?.());
  await modal.getByRole('button', { name: 'Riprova controllo' }).click();
  await expect(modal.getByRole('button', { name: 'Riprova [1/10]' })).toBeVisible();
  await expect(modal.getByRole('alert')).toHaveCount(0);
});

test('mostra un errore quando il permesso per la fotocamera è negato', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: async () => Promise.reject(new Error('Permesso negato')) },
      configurable: true,
    });
  });
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  await page.route('**/lucisapp-api/scansioni.php', async (route) => route.fulfill({ json: { scansioni: [] } }));
  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Nuova scansione' }).click();
  await expect(page.getByRole('alert')).toContainText('Impossibile avviare la fotocamera');
});

test('rilascia la fotocamera se il permesso arriva dopo avere lasciato la pagina', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const stream = canvas.captureStream();
    window.testStream = stream;
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: () =>
          new Promise<MediaStream>((resolve) => {
            window.releaseCamera = () => resolve(stream);
          }),
      },
      configurable: true,
    });
  });
  await page.route('**/lucisapp-api/auth.php*', async (route) =>
    route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } }),
  );
  await page.route('**/lucisapp-api/scansioni.php', async (route) => route.fulfill({ json: { scansioni: [] } }));
  await page.goto('/tabs/tab2');
  await page.getByRole('button', { name: 'Nuova scansione' }).click();
  await page.getByRole('tab', { name: 'Scheda' }).click();
  await page.evaluate(() => {
    if (!window.releaseCamera) throw new Error('Richiesta fotocamera non avviata');
    window.releaseCamera();
  });
  await expect.poll(() => page.evaluate(() => window.testStream?.getTracks()[0].readyState)).toBe('ended');
});
