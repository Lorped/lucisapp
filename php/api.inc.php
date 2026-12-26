<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}

function requireSheetSession(): string
{
    session_name('lucisapp_session');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    ini_set('session.use_strict_mode', '1');
    session_start();
    if (!isset($_SESSION['scheda_id']) || !is_string($_SESSION['scheda_id'])) {
        respond(401, ['error' => 'Autenticazione richiesta']);
    }
    return $_SESSION['scheda_id'];
}

function connectDatabase(): mysqli
{
    mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
    $config = getenv('LUCIS_DB_CONFIG') ?: __DIR__ . '/db2.inc.php';
    if (!is_file($config)) {
        throw new RuntimeException('Configurazione database mancante');
    }
    require $config;
    if (!isset($db) || !($db instanceof mysqli)) {
        throw new RuntimeException('Connessione database non disponibile');
    }
    return $db;
}

function activeSheet(mysqli $db, string $sheetId): array
{
    $statement = $db->prepare('SELECT s.id_evento, e.status FROM scheda s
        JOIN evento e ON e.id_evento = s.id_evento WHERE s.id_scheda = ?');
    $statement->bind_param('s', $sheetId);
    $statement->execute();
    $sheet = $statement->get_result()->fetch_assoc();
    if (!$sheet) {
        respond(401, ['error' => 'Autenticazione richiesta']);
    }
    if ($sheet['status'] !== 'attivo') {
        respond(403, ['error' => 'Evento non attivo', 'code' => 'EVENTO_ONHOLD']);
    }
    return $sheet;
}
