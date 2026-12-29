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
$token = is_array($input) ? ($input['token'] ?? null) : null;
if (!is_string($token) || !preg_match('/^[A-Za-z0-9_:\-]{1,512}$/D', $token)) {
    respond(400, ['error' => 'Token non valido']);
}

try {
    $db = connectDatabase();
    activeSheet($db, $sheetId);

    // Un dispositivo riceve le notifiche solo per l'ultima scheda che vi ha effettuato l'accesso.
    $db->begin_transaction();
    $statement = $db->prepare('UPDATE scheda SET push_token = NULL WHERE push_token = ? AND id_scheda <> ?');
    $statement->bind_param('ss', $token, $sheetId);
    $statement->execute();
    $statement = $db->prepare('UPDATE scheda SET push_token = ? WHERE id_scheda = ?');
    $statement->bind_param('ss', $token, $sheetId);
    $statement->execute();
    $db->commit();
    respond(200, ['ok' => true]);
} catch (mysqli_sql_exception | RuntimeException $error) {
    error_log('Lucisapp push token error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
