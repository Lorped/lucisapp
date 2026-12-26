import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    releaseCamera?: () => void;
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
  await modal.getByRole('button', { name: 'Indietro' }).click();
  await expect(page.locator('app-tab2 ion-card').filter({ hasText: 'Enigma risolto' })).toContainText('Una gemma');
  await page.reload();
  await expect(page.locator('app-tab2 ion-card').filter({ hasText: 'Enigma risolto' })).toContainText('Una gemma');
  await page.getByRole('button', { name: 'Nuova scansione' }).click();
  await expect(modal.getByText('Vuoi aprirlo?')).toBeVisible();
  await modal.getByRole('button', { name: 'No', exact: true }).click();
  await expect(modal.getByText('Resta chiuso')).toBeVisible();
  await modal.getByLabel('Risposta all’enigma').fill('sbagliata');
  for (let attempt = 0; attempt < 10; attempt++) {
    await modal.getByRole('button', { name: attempt === 0 ? /Invia/ : /Riprova/ }).click();
    if (attempt < 9) await expect(modal.getByRole('button', { name: `Riprova [${attempt + 1}/10]` })).toBeVisible();
  }
  await expect(page.getByRole('alert')).toHaveText('Tentativi esauriti per questo enigma.');
  await expect(page.locator('app-tab2 ion-card').filter({ hasText: 'Enigma risolto' })).toContainText('Una gemma');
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
