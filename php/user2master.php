<?php
declare(strict_types=1);

require __DIR__ . '/api.inc.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(405, ['error' => 'Metodo non consentito']);
}
if (!preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    respond(415, ['error' => 'Formato non supportato']);
}
$sessionSheetId = requireSheetSession();
$input = json_decode(file_get_contents('php://input'), true);
$sheetId = is_array($input) ? ($input['id_scheda'] ?? null) : null;
$text = is_array($input) ? ($input['testo'] ?? null) : null;
$text = is_string($text) ? trim($text) : '';
if (!is_string($sheetId) || !preg_match('/^.{1,2048}$/usD', $text)) {
    respond(400, ['error' => 'Messaggio non valido']);
}
// Il mittente dichiarato deve essere la scheda che ha effettuato l'accesso.
if ($sheetId !== $sessionSheetId) {
    respond(403, ['error' => 'Scheda non autorizzata']);
}

try {
    $db = connectDatabase();
    activeSheet($db, $sheetId);

    // destinatario 0 = Narrazione
    $statement = $db->prepare('INSERT INTO messaggi (id_scheda, id_evento, nome_personaggio, destinatario, testo)
        SELECT id_scheda, id_evento, nome_personaggio, 0, ? FROM scheda WHERE id_scheda = ?');
    $statement->bind_param('ss', $text, $sheetId);
    $statement->execute();
    respond(201, ['ok' => true]);
} catch (mysqli_sql_exception | RuntimeException $error) {
    error_log('Lucisapp user2master error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
