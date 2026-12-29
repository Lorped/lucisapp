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

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
if (!in_array($method, ['GET', 'POST'], true) || !in_array($action, ['', 'logout'], true)
    || ($action === 'logout' && $method !== 'POST')) {
    respond(405, ['error' => 'Metodo non consentito']);
}
if ($method === 'POST' && !preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    respond(415, ['error' => 'Formato non supportato']);
}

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

if ($action === 'logout') {
    if (isset($_SESSION['scheda_id']) && is_string($_SESSION['scheda_id'])) {
        // Un errore del database non deve impedire la chiusura della sessione.
        try {
            mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
            $config = getenv('LUCIS_DB_CONFIG') ?: __DIR__ . '/db2.inc.php';
            if (!is_file($config)) {
                throw new RuntimeException('Configurazione database mancante');
            }
            require $config;
            $statement = $db->prepare('UPDATE scheda SET push_token = NULL WHERE id_scheda = ?');
            $statement->bind_param('s', $_SESSION['scheda_id']);
            $statement->execute();
        } catch (mysqli_sql_exception | RuntimeException $error) {
            error_log('Lucisapp push token removal error: ' . $error->getMessage());
        }
    }
    $_SESSION = [];
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'],
        'secure' => $params['secure'],
        'httponly' => $params['httponly'],
        'samesite' => $params['samesite'],
    ]);
    session_destroy();
    respond(200, ['ok' => true]);
}

if ($method === 'POST') {
    $_SESSION = [];
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input) || !isset($input['userid'], $input['password'])
        || !is_string($input['userid']) || !is_string($input['password'])
        || $input['userid'] === '' || strlen($input['userid']) > 400
        || $input['password'] === '' || strlen($input['password']) > 72
        || str_contains($input['password'], "\0")) {
        respond(400, ['error' => 'Credenziali non valide']);
    }
} elseif (!isset($_SESSION['scheda_id']) || !is_string($_SESSION['scheda_id'])) {
    respond(401, ['error' => 'Autenticazione richiesta']);
}

try {
    mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
    $config = getenv('LUCIS_DB_CONFIG') ?: __DIR__ . '/db2.inc.php';
    if (!is_file($config)) {
        throw new RuntimeException('Configurazione database mancante');
    }
    require $config;
    if (!isset($db) || !($db instanceof mysqli)) {
        throw new RuntimeException('Connessione database non disponibile');
    }
    if ($method === 'POST') {
        $statement = $db->prepare('SELECT s.id_scheda, s.id_evento, s.userid, s.password_hash, e.status
            FROM scheda s JOIN evento e ON e.id_evento = s.id_evento WHERE s.userid = ? LIMIT 2');
        $statement->bind_param('s', $input['userid']);
    } else {
        $statement = $db->prepare('SELECT s.id_scheda, s.id_evento, s.userid, e.status
            FROM scheda s JOIN evento e ON e.id_evento = s.id_evento WHERE s.id_scheda = ?');
        $statement->bind_param('s', $_SESSION['scheda_id']);
    }
    $statement->execute();
    $result = $statement->get_result();
    $user = $result->fetch_assoc();
    if ($method === 'POST' && $user && $result->fetch_assoc()) {
        error_log('Lucisapp authentication: userid duplicato');
        respond(409, ['error' => 'Utenza non univoca']);
    }
    if (!$user || ($method === 'POST' && !password_verify($input['password'], $user['password_hash']))) {
        $_SESSION = [];
        respond(401, ['error' => 'Credenziali non valide']);
    }
    if ($user['status'] !== 'attivo') {
        $_SESSION = [];
        respond(403, ['error' => 'Evento non attivo', 'code' => 'EVENTO_ONHOLD']);
    }
    if ($method === 'POST') {
        session_regenerate_id(true);
        $_SESSION['scheda_id'] = (string) $user['id_scheda'];
    }
    respond(200, ['user' => [
        'id' => (string) $user['id_scheda'],
        'userid' => $user['userid'],
        'eventId' => (int) $user['id_evento'],
    ]]);
} catch (mysqli_sql_exception | RuntimeException $error) {
    error_log('Lucisapp authentication error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
