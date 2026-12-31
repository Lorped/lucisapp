<?php
declare(strict_types=1);

require __DIR__ . '/api.inc.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(405, ['error' => 'Metodo non consentito']);
}
if (!preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    respond(415, ['error' => 'Formato non supportato']);
}
$sheetId = requireSheetSession();
$input = json_decode(file_get_contents('php://input'), true);
$barcode = is_array($input) ? ($input['barcode'] ?? null) : null;
$answer = is_array($input) ? ($input['risposta'] ?? null) : null;
if (!is_string($barcode) || !preg_match('/^[0-9]{1,25}$/D', $barcode) || !in_array($answer, ['SI', 'NO'], true)) {
    respond(400, ['error' => 'Risposta non valida']);
}

try {
    $db = connectDatabase();
    $sheet = activeSheet($db, $sheetId);

    // Si può rispondere solo per un oggetto con domanda già scansionato dalla scheda.
    $statement = $db->prepare("INSERT INTO messaggi (id_scheda, id_evento, nome_personaggio, destinatario, testo)
        SELECT sc.id_scheda, sc.id_evento, sc.nome_personaggio, 0,
            CONCAT('Ha risposto ', ?, ' alla domanda dell''oggetto ', o.nomeoggetto)
        FROM scheda sc
        JOIN scansione s ON s.id_scheda = sc.id_scheda
        JOIN oggetto o ON o.id_oggetto = s.id_oggetto AND o.id_evento = sc.id_evento
        WHERE sc.id_scheda = ? AND sc.id_evento = ? AND o.barcode = ? AND TRIM(o.domanda) <> ''");
    $statement->bind_param('ssss', $answer, $sheetId, $sheet['id_evento'], $barcode);
    $statement->execute();
    if ($statement->affected_rows !== 1) {
        respond(404, ['error' => 'Domanda non disponibile']);
    }
    respond(201, ['ok' => true]);
} catch (mysqli_sql_exception | RuntimeException $error) {
    error_log('Lucisapp risposta error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
