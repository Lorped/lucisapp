<?php
declare(strict_types=1);

require __DIR__ . '/api.inc.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    respond(405, ['error' => 'Metodo non consentito']);
}
$sheetId = requireSheetSession();

try {
    $db = connectDatabase();
    $sheet = activeSheet($db, $sheetId);

    // id_scheda 0 = Narrazione; destinatario -1 = tutti i personaggi dell'evento
    $statement = $db->prepare("SELECT id_messaggio, ora, testo,
            IF(id_scheda = 0, 'Narrazione', nome_personaggio) AS mittente
        FROM messaggi
        WHERE (id_scheda = ? OR destinatario = ? OR destinatario = -1)
            AND id_evento = ?
        ORDER BY ora DESC, id_messaggio DESC");
    $statement->bind_param('sss', $sheetId, $sheetId, $sheet['id_evento']);
    $statement->execute();
    $messages = [];
    foreach ($statement->get_result() as $row) {
        $messages[] = [
            'id' => (int) $row['id_messaggio'],
            'ora' => $row['ora'],
            'mittente' => $row['mittente'],
            'testo' => $row['testo'],
        ];
    }
    respond(200, ['messaggi' => $messages]);
} catch (mysqli_sql_exception | RuntimeException | JsonException $error) {
    error_log('Lucisapp messaggi error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
