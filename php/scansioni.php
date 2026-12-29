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
$sheetId = requireSheetSession();
$input = $method === 'POST' ? json_decode(file_get_contents('php://input'), true) : null;
if ($method === 'POST' && (!is_array($input) || !isset($input['barcode'], $input['risposta'])
    || !is_string($input['barcode']) || !preg_match('/^[0-9]{1,25}$/D', $input['barcode'])
    || !is_string($input['risposta']) || trim($input['risposta']) === ''
    || !preg_match('/^.{1,1024}$/usD', $input['risposta']))) {
    respond(400, ['error' => 'Risposta non valida']);
}

try {
    $db = connectDatabase();
    $sheet = activeSheet($db, $sheetId);
    if ($method === 'GET') {
        $statement = $db->prepare('SELECT o.id_oggetto, o.nomeoggetto, o.descrizione, s.data_scansione, s.esito,
            s.enigma_risolto, s.premio_enigma
            FROM scansione s JOIN oggetto o ON o.id_oggetto = s.id_oggetto
            WHERE s.id_scheda = ? AND o.id_evento = ?
            ORDER BY s.data_scansione DESC, s.id_oggetto DESC');
        $statement->bind_param('ss', $sheetId, $sheet['id_evento']);
        $statement->execute();
        $history = [];
        $historyIndexes = [];
        foreach ($statement->get_result() as $row) {
            $historyIndexes[(int) $row['id_oggetto']] = count($history);
            $history[] = [
                'nomeoggetto' => $row['nomeoggetto'],
                'descrizione' => $row['descrizione'],
                'data_scansione' => $row['data_scansione'],
                'esito' => json_decode($row['esito'], true, 512, JSON_THROW_ON_ERROR),
                'enigma_risolto' => (bool) $row['enigma_risolto'],
                'premio_enigma' => $row['premio_enigma'],
            ];
        }
        $statement = $db->prepare('SELECT c.id_oggetto, c.nomegruppo, c.completamento
            FROM completamento_gruppo c JOIN oggetto o ON o.id_oggetto = c.id_oggetto
            WHERE c.id_scheda = ? AND o.id_evento = ? ORDER BY c.id_completamento');
        $statement->bind_param('ss', $sheetId, $sheet['id_evento']);
        $statement->execute();
        foreach ($statement->get_result() as $completion) {
            $index = $historyIndexes[(int) $completion['id_oggetto']] ?? null;
            if ($index !== null) {
                $history[$index]['esito'][] = [
                    'motivo' => $completion['nomegruppo'],
                    'descrizione' => $completion['completamento'],
                ];
            }
        }
        respond(200, ['scansioni' => $history]);
    }

    $statement = $db->prepare('SELECT o.id_oggetto, o.enigma, o.soluzione, o.premio
        FROM scansione s JOIN oggetto o ON o.id_oggetto = s.id_oggetto
        WHERE s.id_scheda = ? AND o.id_evento = ? AND o.barcode = ?');
    $statement->bind_param('sss', $sheetId, $sheet['id_evento'], $input['barcode']);
    $statement->execute();
    $object = $statement->get_result()->fetch_assoc();
    if (!$object || $object['enigma'] === null || trim($object['enigma']) === ''
        || $object['soluzione'] === null || trim($object['soluzione']) === '') {
        respond(404, ['error' => 'Enigma non disponibile']);
    }
    if (!function_exists('mb_strtoupper')) {
        throw new RuntimeException('Estensione mbstring non disponibile');
    }
    if (mb_strtoupper(trim($input['risposta']), 'UTF-8') !== mb_strtoupper(trim($object['soluzione']), 'UTF-8')) {
        respond(200, ['corretta' => false]);
    }
    $db->begin_transaction();
    // Il blocco della riga evita un doppio messaggio con richieste contemporanee.
    $statement = $db->prepare('SELECT enigma_risolto FROM scansione WHERE id_scheda = ? AND id_oggetto = ? FOR UPDATE');
    $statement->bind_param('si', $sheetId, $object['id_oggetto']);
    $statement->execute();
    $scan = $statement->get_result()->fetch_assoc();
    if ($scan && !$scan['enigma_risolto']) {
        $statement = $db->prepare("INSERT INTO messaggi (id_scheda, id_evento, nome_personaggio, destinatario, testo)
            SELECT sc.id_scheda, sc.id_evento, sc.nome_personaggio, 0,
                CONCAT('Ha risolto l''enigma dell''oggetto ', o.nomeoggetto)
            FROM scheda sc JOIN oggetto o ON o.id_evento = sc.id_evento
            WHERE sc.id_scheda = ? AND o.id_oggetto = ?");
        $statement->bind_param('si', $sheetId, $object['id_oggetto']);
        $statement->execute();
    }
    $statement = $db->prepare('UPDATE scansione SET enigma_risolto = 1, premio_enigma = ?
        WHERE id_scheda = ? AND id_oggetto = ?');
    $statement->bind_param('ssi', $object['premio'], $sheetId, $object['id_oggetto']);
    $statement->execute();
    $db->commit();
    respond(200, ['corretta' => true, 'premio' => $object['premio']]);
} catch (mysqli_sql_exception | RuntimeException | JsonException $error) {
    error_log('Lucisapp scansioni error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
