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

  await page.goto('/tabs/tab1');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Username').fill('utente');
  await page.getByLabel('Password', { exact: true }).fill('errata');
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Utente o password errati.');
  await page.getByLabel('Password', { exact: true }).fill('segreto');
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page).toHaveURL(/\/tabs\/tab1$/);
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
