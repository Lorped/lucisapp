<?php
declare(strict_types=1);

require __DIR__ . '/api.inc.php';

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'POST'], true)) {
    respond(405, ['error' => 'Metodo non consentito']);
}
if ($method === 'POST' && !preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    respond(415, ['error' => 'Formato non supportato']);
}
$sessionSheetId = requireSheetSession();
$input = $method === 'POST' ? json_decode(file_get_contents('php://input'), true) : $_GET;
if (!is_array($input)) {
    respond(400, ['error' => 'Dati non validi']);
}
$sheetId = $input['id_scheda'] ?? null;
$barcode = $input['barcode'] ?? null;
if (!is_string($sheetId) || !preg_match('/^[1-9][0-9]{0,19}$/D', $sheetId)
    || (strlen($sheetId) === 20 && strcmp($sheetId, '18446744073709551615') > 0)
    || !is_string($barcode) || $barcode === '' || strlen($barcode) > 25
    || preg_match('/[\x00-\x1f\x7f]/', $barcode)) {
    respond(400, ['error' => 'Scheda o barcode non validi']);
}
if ($sheetId !== $sessionSheetId) {
    respond(403, ['error' => 'Scheda non autorizzata']);
}

try {
    $db = connectDatabase();
    $sheet = activeSheet($db, $sheetId);

    $statement = $db->prepare('SELECT id_oggetto, id_evento, nomeoggetto, descrizione,
        domanda, r1, r2, enigma, soluzione, premio FROM oggetto WHERE barcode = ?');
    $statement->bind_param('s', $barcode);
    $statement->execute();
    $object = $statement->get_result()->fetch_assoc();
    if (!$object) {
        respond(200, ['nomeoggetto' => 'Errore', 'descrizione' => 'oggetto non riconosciuto']);
    }
    if ((string) $object['id_evento'] !== (string) $sheet['id_evento']) {
        respond(200, ['nomeoggetto' => 'Errore', 'descrizione' => 'Oggetto di altro evento']);
    }

    $statement = $db->prepare("SELECT c.nome, o.testo_opzione
        FROM opzione_oggetto o
        JOIN campo_evento c ON c.id_campo = o.id_campo AND c.id_evento = ?
        JOIN valore_scheda v ON v.id_campo = c.id_campo AND v.id_evento = c.id_evento
            AND v.tipo = c.tipo AND v.id_scheda = ?
        WHERE o.id_oggetto = ? AND (
            (c.tipo = 'N' AND v.valore_numerico >= o.valore)
            OR c.tipo = 'A'
            OR (c.tipo = 'L' AND v.id_opzione = o.valore)
        )
        ORDER BY o.id_opzione");
    $statement->bind_param('ssi', $sheet['id_evento'], $sheetId, $object['id_oggetto']);
    $statement->execute();
    $out = ['nomeoggetto' => $object['nomeoggetto'], 'descrizione' => $object['descrizione'], 'esito' => []];
    foreach ($statement->get_result() as $option) {
        $out['esito'][] = ['motivo' => $option['nome'], 'descrizione' => $option['testo_opzione']];
    }
    if ($method === 'POST') {
        $options = json_encode($out['esito'], JSON_THROW_ON_ERROR);
        $statement = $db->prepare('INSERT INTO scansione (id_scheda, id_oggetto, esito)
            VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE esito = ?');
        $statement->bind_param('siss', $sheetId, $object['id_oggetto'], $options, $options);
        $statement->execute();
    }
    $statement = $db->prepare('SELECT enigma_risolto, premio_enigma FROM scansione
        WHERE id_scheda = ? AND id_oggetto = ?');
    $statement->bind_param('si', $sheetId, $object['id_oggetto']);
    $statement->execute();
    $scan = $statement->get_result()->fetch_assoc();
    $out['enigma_risolto'] = $scan ? (bool) $scan['enigma_risolto'] : false;
    $out['premio_enigma'] = $scan['premio_enigma'] ?? null;
    foreach (['domanda', 'r1', 'r2', 'enigma', 'soluzione', 'premio'] as $field) {
        if ($object[$field] !== null) {
            $out[$field] = $object[$field];
        }
    }
    respond(200, $out);
} catch (mysqli_sql_exception | RuntimeException | JsonException $error) {
    error_log('Lucisapp barcode error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
