import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = fileURLToPath(new URL('./barcode-fixture.php', import.meta.url));

test('barcode: autenticazione, evento e condizioni della scheda', async (t) => {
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
  async function barcode(params, cookie = '', headers = {}) {
    const response = await fetch(`${base}/barcode.php?${params}`, {
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers },
    });
    return { status: response.status, json: await response.json() };
  }

  assert.equal((await barcode('id_scheda=1&barcode=000123')).status, 401);
  const cookie = await login('uno');
  assert.equal((await barcode('id_scheda=2&barcode=000123', cookie)).status, 403);
  assert.equal((await barcode('id_scheda=1&barcode=', cookie)).status, 400);
  assert.equal((await barcode('id_scheda[]=1&barcode=000123', cookie)).status, 400);
  assert.equal((await barcode('id_scheda=18446744073709551616&barcode=000123', cookie)).status, 400);
  assert.equal((await fetch(`${base}/barcode.php`, { method: 'PUT' })).status, 405);
  assert.deepEqual(await barcode('id_scheda=1&barcode=non-esiste', cookie), {
    status: 200,
    json: { nomeoggetto: 'Errore', descrizione: 'oggetto non riconosciuto' },
  });
  assert.deepEqual(await barcode('id_scheda=1&barcode=456', cookie), {
    status: 200,
    json: { nomeoggetto: 'Errore', descrizione: 'Oggetto di altro evento' },
  });
  assert.deepEqual(await barcode('id_scheda=1&barcode=789', cookie), {
    status: 200,
    json: {
      nomeoggetto: 'Semplice',
      descrizione: 'Nessuna opzione',
      esito: [],
      enigma_risolto: false,
      premio_enigma: null,
    },
  });
  assert.deepEqual(await barcode('id_scheda=1&barcode=000123', cookie), {
    status: 200,
    json: {
      nomeoggetto: 'Baule',
      descrizione: 'Una descrizione',
      esito: [
        { motivo: 'Forza', descrizione: 'Soglia raggiunta' },
        { motivo: 'Magia', descrizione: 'Attributo presente' },
        { motivo: 'Clan', descrizione: 'Lista corrispondente' },
        { motivo: 'Coraggio opzionale', descrizione: 'Opzionale a zero' },
        { motivo: 'Forza opzionale', descrizione: 'Soglia opzionale raggiunta' },
      ],
      enigma_risolto: true,
      premio_enigma: 'Premio',
      domanda: 'Domanda?',
      r1: 'Sì',
      r2: 'No',
      enigma: 'Enigma',
      soluzione: 'Soluzione',
      premio: 'Premio',
    },
  });
  const savedScan = await fetch(`${base}/barcode.php`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Test-Verify-Scan': '1' },
    body: JSON.stringify({ id_scheda: '1', barcode: '000123' }),
  });
  assert.equal(savedScan.status, 200, serverOutput);
  const savedObject = await savedScan.json();
  assert.equal(savedObject.nomeoggetto, 'Baule');
  assert.equal(savedObject.enigma_risolto, true);
  assert.equal(savedObject.premio_enigma, 'Premio');
  const newScan = await fetch(`${base}/barcode.php`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Test-Verify-Scan': '3' },
    body: JSON.stringify({ id_scheda: '1', barcode: '789' }),
  });
  assert.equal(newScan.status, 200, serverOutput);
  const newObject = await newScan.json();
  assert.equal(newObject.enigma_risolto, false);
  assert.equal(newObject.premio_enigma, null);

  const historyResponse = await fetch(`${base}/scansioni.php`, { headers: { Cookie: cookie } });
  assert.equal(historyResponse.status, 200, serverOutput);
  const { scansioni } = await historyResponse.json();
  assert.equal(scansioni.length, 1);
  assert.equal(scansioni[0].nomeoggetto, 'Baule');
  assert.equal(scansioni[0].enigma_risolto, true);
  assert.equal(scansioni[0].premio_enigma, 'Premio');
  assert.deepEqual(scansioni[0].esito, [{ motivo: 'Forza', descrizione: 'Soglia raggiunta' }]);
  assert.equal((await fetch(`${base}/scansioni.php`)).status, 401);

  async function solve(barcodeValue, answer, session = cookie) {
    const response = await fetch(`${base}/scansioni.php`, {
      method: 'POST',
      headers: { Cookie: session, 'Content-Type': 'application/json' },
      body: JSON.stringify({ barcode: barcodeValue, risposta: answer }),
    });
    return { status: response.status, json: await response.json() };
  }
  assert.deepEqual(await solve('000123', 'sbagliata'), { status: 200, json: { corretta: false } });
  assert.deepEqual(await solve('000123', '  soluzione  '), {
    status: 200,
    json: { corretta: true, premio: 'Premio' },
  });
  assert.equal((await solve('456', 'soluzione')).status, 404);
  assert.equal((await solve('000123', '')).status, 400);
  const secondCookie = await login('due');
  const solvedForSecondSheet = await fetch(`${base}/scansioni.php`, {
    method: 'POST',
    headers: { Cookie: secondCookie, 'Content-Type': 'application/json', 'X-Test-Verify-Enigma': '1' },
    body: JSON.stringify({ barcode: '000123', risposta: 'soluzione' }),
  });
  assert.equal(solvedForSecondSheet.status, 200, serverOutput);
  const second = await barcode('id_scheda=2&barcode=000123', secondCookie);
  assert.equal(second.status, 200, serverOutput);
  assert.equal(second.json.enigma_risolto, false);
  assert.equal(second.json.premio_enigma, null);
  assert.deepEqual(second.json.esito, [
    { motivo: 'Forza', descrizione: 'Soglia raggiunta' },
    { motivo: 'Forza', descrizione: 'Soglia non raggiunta' },
    { motivo: 'Assente', descrizione: 'Attributo assente' },
  ]);

  async function groupScan(barcodeValue, scenario, expectedObject, session = cookie) {
    const response = await fetch(`${base}/barcode.php`, {
      method: 'POST',
      headers: {
        Cookie: session,
        'Content-Type': 'application/json',
        'X-Test-Group': scenario,
        'X-Test-Verify-Group': expectedObject,
      },
      body: JSON.stringify({ id_scheda: session === cookie ? '1' : '2', barcode: barcodeValue }),
    });
    assert.equal(response.status, 200, serverOutput);
    return response.json();
  }
  const completed = { motivo: 'Il tesoro', descrizione: 'Il tesoro è completo' };
  assert.deepEqual((await groupScan('789', 'first', 'none')).esito, []);
  assert.deepEqual((await groupScan('790', 'one-3', 'none')).esito, []);
  assert.deepEqual((await groupScan('789', 'one-4', 'none')).esito, []);
  assert.deepEqual((await groupScan('791', 'two-34', '5')).esito, [completed]);
  assert.deepEqual((await groupScan('790', 'two-35', '4')).esito, [completed]);
  assert.deepEqual((await groupScan('791', 'completed', '5')).esito, []);
  assert.deepEqual((await groupScan('790', 'completed', '5')).esito, []);
  assert.deepEqual((await groupScan('791', 'other-sheet', 'none')).esito, []);
  assert.deepEqual((await groupScan('791', 'other-sheet', 'none', secondCookie)).esito, [completed]);
  const readonlyScan = await barcode('id_scheda=1&barcode=791', cookie, { 'X-Test-Group': 'two-34' });
  assert.deepEqual(readonlyScan.json.esito, []);
  for (const scenario of ['history', 'history-deleted']) {
    const groupHistoryResponse = await fetch(`${base}/scansioni.php`, {
      headers: { Cookie: cookie, 'X-Test-Group': scenario },
    });
    assert.equal(groupHistoryResponse.status, 200, serverOutput);
    const groupHistory = (await groupHistoryResponse.json()).scansioni;
    assert.deepEqual(groupHistory.find((entry) => entry.nomeoggetto === 'Frammento tre').esito, [completed]);
    assert.deepEqual(groupHistory.find((entry) => entry.nomeoggetto === 'Semplice').esito, []);
  }
  for (const expected of ['none', '4', '5']) {
    assert.match(serverOutput, new RegExp(`TEST_GROUP_${expected}_OK`));
  }
  assert.doesNotMatch(serverOutput, /TEST_GROUP_.*_FAIL/);
  assert.deepEqual(await barcode('id_scheda=1&barcode=000123', cookie, { 'X-Test-Onhold': '1' }), {
    status: 403,
    json: { error: 'Evento non attivo', code: 'EVENTO_ONHOLD' },
  });
  for (let i = 0; i < 50 && !serverOutput.includes('TEST_ENIGMA_OK'); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.match(serverOutput, /TEST_SCAN_1_OK/);
  assert.match(serverOutput, /TEST_SCAN_3_OK/);
  assert.match(serverOutput, /TEST_ENIGMA_OK/);
});
