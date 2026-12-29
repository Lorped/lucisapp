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
    $statement = $db->prepare('SELECT s.nome_personaggio, c.id_campo, c.nome, c.tipo,
        v.id_scheda AS valore_presente, v.valore_numerico, o.etichetta
        FROM scheda s
        LEFT JOIN campo_evento c ON c.id_evento = s.id_evento
        LEFT JOIN valore_scheda v ON v.id_scheda = s.id_scheda AND v.id_evento = c.id_evento
            AND v.id_campo = c.id_campo AND v.tipo = c.tipo
        LEFT JOIN opzione_campo o ON o.id_campo = v.id_campo AND o.id_opzione = v.id_opzione
        WHERE s.id_scheda = ? AND s.id_evento = ?
        ORDER BY c.posizione, c.id_campo');
    $statement->bind_param('ss', $sheetId, $sheet['id_evento']);
    $statement->execute();
    $result = $statement->get_result();
    $nomePersonaggio = null;
    $campi = [];
    foreach ($result as $row) {
        $nomePersonaggio = $row['nome_personaggio'];
        if ($row['id_campo'] === null) continue;
        $valore = match ($row['tipo']) {
            'A' => $row['valore_presente'] !== null,
            'N' => $row['valore_numerico'] === null ? null : (int) $row['valore_numerico'],
            'O' => $row['valore_numerico'] === null ? null : (int) $row['valore_numerico'],
            'L' => $row['etichetta'],
            default => throw new RuntimeException('Tipo campo non valido'),
        };
        $campi[] = [
            'id' => (int) $row['id_campo'],
            'nome' => $row['nome'],
            'tipo' => $row['tipo'],
            'valore' => $valore,
        ];
    }
    if ($nomePersonaggio === null) {
        respond(401, ['error' => 'Autenticazione richiesta']);
    }
    respond(200, ['nome_personaggio' => $nomePersonaggio, 'campi' => $campi]);
} catch (mysqli_sql_exception | RuntimeException | JsonException $error) {
    error_log('Lucisapp scheda error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
