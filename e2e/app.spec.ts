import { expect, test } from '@playwright/test';

test('login, navigazione, modalità dark e logout', async ({ page }) => {
  let signedIn = false;
  await page.route('**/lucisapp-api/auth.php*', async (route) => {
    const request = route.request();
    if (request.url().includes('action=logout')) {
      signedIn = false;
      await route.fulfill({ json: { ok: true } });
    } else if (request.method() === 'POST') {
      const { userid, password } = request.postDataJSON();
      if (userid === 'utente' && password === 'segreto') {
        signedIn = true;
        await route.fulfill({ json: { user: { id: '1', userid, eventId: 1 } } });
      } else {
        await route.fulfill({ status: 401, json: { error: 'Credenziali non valide' } });
      }
    } else if (signedIn) {
      await route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } });
    } else {
      await route.fulfill({ status: 401, json: { error: 'Autenticazione richiesta' } });
    }
  });
  await page.route('**/lucisapp-api/scheda.php', async (route) => {
    await route.fulfill({ json: { nome_personaggio: 'Personaggio test', campi: [] } });
  });

  await page.goto('/tabs/tab1');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Username').fill('utente');
  await page.getByLabel('Password', { exact: true }).fill('errata');
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Utente o password errati.');
  await page.getByLabel('Password', { exact: true }).fill('segreto');
  const sheetRequest = page.waitForRequest('**/lucisapp-api/scheda.php');
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page).toHaveURL(/\/tabs\/tab1$/);
  expect((await sheetRequest).method()).toBe('GET');
  await expect(page.locator('app-tab1 ion-title')).toHaveText('Personaggio');
  await expect.poll(async () =>
    page.locator('ion-menu').evaluate((menu) =>
      (menu as HTMLElement & { isOpen: () => Promise<boolean> }).isOpen()
    )
  ).toBe(false);
  await page.getByRole('tab', { name: 'Analizza' }).click();
  await expect(page).toHaveURL(/\/tabs\/tab2$/);
  await page.getByRole('tab', { name: 'Messaggi' }).click();
  await expect(page).toHaveURL(/\/tabs\/tab3$/);
  await expect(page.locator('app-tab3 ion-title')).toHaveText('Messaggi');
  const menuButton = page
    .locator('app-tab3')
    .filter({ has: page.locator('ion-title', { hasText: 'Messaggi' }) })
    .getByRole('button', { name: 'menu' });
  await menuButton.click();
  await page.getByRole('switch', { name: 'Dark Mode' }).click();
  await expect(page.locator('html')).toHaveClass(/ion-palette-dark/);
  await page.reload();
  await expect(page).toHaveURL(/\/tabs\/tab3$/);
  await expect(page.locator('html')).toHaveClass(/ion-palette-dark/);
  await menuButton.click();
  await page.getByRole('button', { name: 'Arbitro in Nero' }).click();
  await expect(page.getByRole('button', { name: 'Invia richiesta' })).toBeDisabled();
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await menuButton.click();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/tabs/tab1');
  await expect(page).toHaveURL(/\/login$/);
});

test('mostra i campi nelle rispettive colonne e solo gli attributi attivi', async ({ page }) => {
  await page.route('**/lucisapp-api/auth.php', async (route) => {
    await route.fulfill({ json: { user: { id: '1', userid: 'utente', eventId: 1 } } });
  });
  await page.route('**/lucisapp-api/scheda.php', async (route) => {
    await route.fulfill({
      json: {
        nome_personaggio: 'Aria',
        campi: [
          { id: 1, nome: 'Clan', tipo: 'L', valore: 'Lupi' },
          { id: 2, nome: 'Forza', tipo: 'N', valore: 3 },
          { id: 3, nome: 'Gilda', tipo: 'L', valore: 'Esploratori' },
          { id: 4, nome: 'Magia', tipo: 'A', valore: true },
          { id: 5, nome: 'Casata', tipo: 'L', valore: null },
          { id: 6, nome: 'Destrezza', tipo: 'O', valore: 0 },
          { id: 7, nome: 'Volontà', tipo: 'N', valore: 5 },
          { id: 8, nome: 'Saggezza', tipo: 'O', valore: null },
          { id: 9, nome: 'Coraggio', tipo: 'A', valore: false },
          { id: 10, nome: 'Furtivo', tipo: 'A', valore: true },
          { id: 11, nome: 'Saggio', tipo: 'A', valore: true },
          { id: 12, nome: 'Astuto', tipo: 'A', valore: true },
          { id: 13, nome: 'Fortunato', tipo: 'A', valore: false },
          { id: 14, nome: 'Tempra opzionale', tipo: 'O', valore: 4 },
        ],
      },
    });
  });
  await page.goto('/tabs/tab1');
  const columns = page.locator('app-tab1 ion-grid .campo-lista');
  await expect(columns).toHaveCount(3);
  await expect(columns.nth(0)).toContainText('Clan:');
  await expect(columns.nth(0)).toContainText('Lupi');
  await expect(columns.nth(1)).toContainText('Gilda:');
  await expect(columns.nth(1)).toContainText('Esploratori');
  await expect(columns.nth(2)).toContainText('Casata:');
  await expect(columns.nth(2).getByLabel('Valore non disponibile')).toHaveText('—');
  await expect(columns.nth(0)).not.toContainText('Forza');
  await expect(page.locator('app-tab1 ion-grid')).not.toContainText('Magia');
  const first = await columns.nth(0).boundingBox();
  const second = await columns.nth(1).boundingBox();
  const third = await columns.nth(2).boundingBox();
  if (!first || !second || !third) throw new Error('Campi della griglia non visibili');
  expect(second.x).toBeGreaterThan(first.x);
  expect(second.y).toBe(first.y);
  expect(third.y).toBeGreaterThan(first.y);
  const numericColumns = page.locator('app-tab1 ion-grid .campo-numerico');
  await expect(numericColumns).toHaveCount(2);
  await expect(numericColumns.nth(0)).toContainText('Forza:');
  await expect(numericColumns.nth(0).locator('.valore-numerico')).toHaveText('3');
  await expect(numericColumns.nth(1)).toContainText('Volontà:');
  await expect(numericColumns.nth(1).locator('.valore-numerico')).toHaveText('5');
  const numericFirst = await numericColumns.nth(0).boundingBox();
  const numericSecond = await numericColumns.nth(1).boundingBox();
  if (!numericFirst || !numericSecond) {
    throw new Error('Campi numerici non visibili');
  }
  expect(numericSecond.x).toBeGreaterThan(numericFirst.x);
  expect(numericSecond.y).toBe(numericFirst.y);
  const optionalColumns = page.locator('app-tab1 .campo-opzionale');
  await expect(optionalColumns).toHaveCount(3);
  await expect(optionalColumns.nth(0)).toContainText('Destrezza:');
  await expect(optionalColumns.nth(0).locator('.valore-opzionale')).toHaveText('0');
  await expect(optionalColumns.nth(1).getByLabel('Valore non disponibile')).toHaveText('—');
  await expect(optionalColumns.nth(2)).toContainText('Tempra opzionale:');
  const optionalFilter = page.getByLabel('Mostra tutte le caratteristiche opzionali');
  await expect(optionalFilter).toBeChecked();
  await optionalFilter.uncheck();
  await expect(optionalColumns).toHaveCount(1);
  await expect(optionalColumns.nth(0).locator('.valore-opzionale')).toHaveText('4');
  await optionalFilter.check();
  await expect(optionalColumns).toHaveCount(3);
  const attributes = page.getByRole('group', { name: 'Attributi attivi' });
  const attributeColumns = attributes.locator('.campo-attributo');
  await expect(attributeColumns).toHaveText(['Magia', 'Furtivo', 'Saggio', 'Astuto']);
  await expect(attributes).not.toContainText('Coraggio');
  await expect(attributes).not.toContainText('Fortunato');
  await expect(attributes).not.toContainText('Forza');
  const attributeFirst = await attributeColumns.nth(0).boundingBox();
  const attributeSecond = await attributeColumns.nth(1).boundingBox();
  const attributeThird = await attributeColumns.nth(2).boundingBox();
  const attributeFourth = await attributeColumns.nth(3).boundingBox();
  if (!attributeFirst || !attributeSecond || !attributeThird || !attributeFourth) {
    throw new Error('Attributi non visibili');
  }
  expect(attributeSecond.x).toBeGreaterThan(attributeFirst.x);
  expect(attributeThird.x).toBeGreaterThan(attributeSecond.x);
  expect(attributeSecond.y).toBe(attributeFirst.y);
  expect(attributeThird.y).toBe(attributeFirst.y);
  expect(attributeFourth.x).toBe(attributeFirst.x);
  expect(attributeFourth.y).toBeGreaterThan(attributeFirst.y);
  const value = columns.nth(0).locator('.valore-lista');
  const numericValue = numericColumns.nth(0).locator('.valore-numerico');
  await expect(value).toHaveCSS('color', 'rgb(176, 0, 32)');
  await expect(numericValue).toHaveCSS('color', 'rgb(176, 0, 32)');
  await page.evaluate(() => document.documentElement.classList.add('ion-palette-dark'));
  await expect(value).toHaveCSS('color', 'rgb(255, 138, 128)');
  await expect(numericValue).toHaveCSS('color', 'rgb(255, 138, 128)');
});

test('segnala evento non attivo ed errore di rete', async ({ page }) => {
  let offline = false;
  await page.route('**/lucisapp-api/auth.php', async (route) => {
    if (offline) {
      await route.abort('failed');
    } else {
      await route.fulfill({ status: 403, json: { code: 'EVENTO_ONHOLD' } });
    }
  });
  await page.goto('/login');
  await page.getByLabel('Username').fill('utente');
  await page.getByLabel('Password', { exact: true }).fill('segreto');
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Evento non attivo.');
  offline = true;
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Errore di rete');
});
