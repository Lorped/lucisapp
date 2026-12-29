import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = fileURLToPath(new URL('./scheda-fixture.php', import.meta.url));

test('scheda: campi tipizzati e isolamento della sessione e dell’evento', async (t) => {
  assert.ok(process.env.LUCIS_TEST_DB_CONFIG, 'Impostare LUCIS_TEST_DB_CONFIG');
  const socket = createServer();
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close((error) => (error ? reject(error) : resolve())));
  const server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', `${root}php`], {
    env: { ...process.env, LUCIS_DB_CONFIG: fixture },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let serverOutput = '';
  server.stderr.on('data', (data) => (serverOutput += data));
  t.after(() => server.kill());
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${base}/auth.php`);
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert.ok(ready, `Server PHP non avviato: ${serverOutput}`);

  async function login(userid) {
    const response = await fetch(`${base}/auth.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userid, password: 'password-test' }),
    });
    assert.equal(response.status, 200, serverOutput);
    return response.headers.get('set-cookie').split(';')[0];
  }

  assert.equal((await fetch(`${base}/scheda.php`)).status, 401);
  assert.equal((await fetch(`${base}/scheda.php`, { method: 'POST' })).status, 405);
  const cookie = await login('uno');
  const response = await fetch(`${base}/scheda.php?id_scheda=2`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 200, serverOutput);
  assert.deepEqual(await response.json(), {
    nome_personaggio: 'Aria',
    campi: [
      { id: 2, nome: 'Magia', tipo: 'A', valore: true },
      { id: 1, nome: 'Forza', tipo: 'N', valore: 0 },
      { id: 3, nome: 'Coraggio', tipo: 'A', valore: false },
      { id: 4, nome: 'Clan', tipo: 'L', valore: 'Lupi' },
      { id: 5, nome: 'Destrezza', tipo: 'N', valore: null },
      { id: 6, nome: 'Gilda', tipo: 'L', valore: null },
      { id: 8, nome: 'Coraggio opzionale', tipo: 'O', valore: 0 },
      { id: 9, nome: 'Fortuna opzionale', tipo: 'O', valore: null },
    ],
  });
  const secondCookie = await login('due');
  const second = await fetch(`${base}/scheda.php`, { headers: { Cookie: secondCookie } });
  assert.equal(second.status, 200, serverOutput);
  const secondSheet = await second.json();
  assert.equal(secondSheet.nome_personaggio, 'Boreas');
  assert.deepEqual(secondSheet.campi[0], { id: 2, nome: 'Magia', tipo: 'A', valore: false });
  assert.deepEqual(secondSheet.campi[1], { id: 1, nome: 'Forza', tipo: 'N', valore: 5 });
  assert.deepEqual(secondSheet.campi[2], { id: 3, nome: 'Coraggio', tipo: 'A', valore: true });
  assert.deepEqual(secondSheet.campi[6], { id: 8, nome: 'Coraggio opzionale', tipo: 'O', valore: null });

  const emptyCookie = await login('vuoto');
  const empty = await fetch(`${base}/scheda.php`, { headers: { Cookie: emptyCookie } });
  assert.equal(empty.status, 200, serverOutput);
  assert.deepEqual(await empty.json(), { nome_personaggio: 'Vuoto', campi: [] });
  const onhold = await fetch(`${base}/scheda.php`, { headers: { Cookie: cookie, 'X-Test-Onhold': '1' } });
  assert.equal(onhold.status, 403, serverOutput);
  assert.equal((await onhold.json()).code, 'EVENTO_ONHOLD');
});
