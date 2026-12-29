import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = fileURLToPath(new URL('./backend-fixture.php', import.meta.url));

test('autenticazione, evento sospeso e sessione', async (t) => {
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
  const url = `http://127.0.0.1:${port}/auth.php`;
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(url);
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert.ok(ready, `Server PHP non avviato: ${serverOutput}`);

  async function request(method, body, cookie = '', action = '', onHold = false) {
    const response = await fetch(url + action, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(onHold ? { 'X-Test-Onhold': '1' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const json = await response.json();
    return { status: response.status, json, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }

  assert.equal((await request('GET')).status, 401);
  assert.equal((await request('POST', { userid: 'attivo', password: 'errata' })).status, 401);
  assert.equal((await request('POST', { userid: 'sospeso', password: 'errata' })).status, 401);
  const suspended = await request('POST', { userid: 'sospeso', password: 'password-test' });
  assert.equal(suspended.status, 403);
  assert.equal(suspended.json.code, 'EVENTO_ONHOLD');
  assert.equal((await request('POST', { userid: 'duplicato', password: 'password-test' })).status, 409);
  const login = await request('POST', { userid: 'attivo', password: 'password-test' });
  assert.equal(login.status, 200, serverOutput);
  assert.deepEqual(login.json.user, { id: '1', userid: 'attivo', eventId: 1 });
  assert.ok(login.cookie);
  assert.equal((await request('GET', undefined, login.cookie)).status, 200);

  const saveToken = async (token, cookie) => {
    const response = await fetch(`http://127.0.0.1:${port}/push.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ token }),
    });
    return response.status;
  };
  assert.equal(await saveToken('abc:DEF_123-x', ''), 401);
  assert.equal(await saveToken("x' OR 1=1", login.cookie), 400);
  assert.equal(await saveToken('abc:DEF_123-x', login.cookie), 200, serverOutput);

  assert.equal((await request('POST', {}, login.cookie, '?action=logout')).status, 200);
  assert.doesNotMatch(serverOutput, /push token removal error/);
  assert.equal((await request('GET', undefined, login.cookie)).status, 401);

  const secondLogin = await request('POST', { userid: 'attivo', password: 'password-test' });
  assert.ok(secondLogin.cookie);
  const changedEvent = await request('GET', undefined, secondLogin.cookie, '', true);
  assert.equal(changedEvent.status, 403);
  assert.equal(changedEvent.json.code, 'EVENTO_ONHOLD');
  assert.equal((await request('GET', undefined, secondLogin.cookie)).status, 401);
});
