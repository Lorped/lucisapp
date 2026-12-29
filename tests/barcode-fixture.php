<?php
declare(strict_types=1);

$config = getenv('LUCIS_TEST_DB_CONFIG');
if (!$config || !is_file($config)) {
    throw new RuntimeException('LUCIS_TEST_DB_CONFIG non configurato');
}
require $config;
$db->query("CREATE TEMPORARY TABLE evento (id_evento INT UNSIGNED PRIMARY KEY, status ENUM('attivo', 'onhold') NOT NULL)");
$db->query("CREATE TEMPORARY TABLE scheda (
    id_scheda BIGINT UNSIGNED PRIMARY KEY, id_evento INT UNSIGNED NOT NULL,
    userid VARCHAR(100) NOT NULL, password_hash VARBINARY(255) NOT NULL
)");
$db->query("CREATE TEMPORARY TABLE oggetto (
    id_oggetto INT PRIMARY KEY, id_evento INT UNSIGNED NOT NULL, barcode VARCHAR(25) NOT NULL,
    nomeoggetto VARCHAR(1024) NOT NULL, descrizione TEXT NOT NULL, domanda VARCHAR(1024),
    r1 VARCHAR(1024), r2 VARCHAR(1024), enigma VARCHAR(1024), soluzione VARCHAR(1024), premio VARCHAR(1024)
)");
$db->query("CREATE TEMPORARY TABLE campo_evento (
    id_campo INT UNSIGNED PRIMARY KEY, id_evento INT UNSIGNED NOT NULL, nome VARCHAR(100) NOT NULL, tipo CHAR(1) NOT NULL
)");
$db->query("CREATE TEMPORARY TABLE valore_scheda (
    id_scheda BIGINT UNSIGNED NOT NULL, id_evento INT UNSIGNED NOT NULL, id_campo INT UNSIGNED NOT NULL,
    tipo CHAR(1) NOT NULL, valore_numerico DECIMAL(18,4), id_opzione INT UNSIGNED
)");
$db->query("CREATE TEMPORARY TABLE opzione_oggetto (
    id_opzione INT PRIMARY KEY, id_oggetto INT NOT NULL, id_campo INT UNSIGNED NOT NULL,
    valore BIGINT NOT NULL, testo_opzione VARCHAR(1024) NOT NULL
)");
$db->query("CREATE TEMPORARY TABLE scansione (
    id_scheda BIGINT UNSIGNED NOT NULL, id_oggetto INT NOT NULL,
    data_scansione TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, esito JSON NOT NULL,
    enigma_risolto BOOLEAN NOT NULL DEFAULT FALSE, premio_enigma VARCHAR(1024) DEFAULT NULL,
    PRIMARY KEY (id_scheda, id_oggetto)
)");
$db->query("CREATE TEMPORARY TABLE gruppi_oggetti (
    id_gruppo INT PRIMARY KEY, id_evento INT UNSIGNED NOT NULL,
    nomegruppo VARCHAR(150) NOT NULL, completamento VARCHAR(1024) NOT NULL
)");
$db->query("CREATE TEMPORARY TABLE gruppi_oggetti_membri (
    id_gruppo INT NOT NULL, id_oggetto INT NOT NULL, PRIMARY KEY (id_gruppo, id_oggetto)
)");
$db->query("CREATE TEMPORARY TABLE completamento_gruppo (
    id_completamento BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    id_scheda BIGINT UNSIGNED NOT NULL, id_gruppo INT DEFAULT NULL, id_oggetto INT NOT NULL,
    nomegruppo VARCHAR(150) NOT NULL, completamento VARCHAR(1024) NOT NULL,
    UNIQUE KEY (id_scheda, id_gruppo)
)");
$db->query("INSERT INTO evento VALUES (1, 'attivo'), (2, 'attivo'), (3, 'onhold')");
$hash = password_hash('password-test', PASSWORD_DEFAULT);
$statement = $db->prepare('INSERT INTO scheda VALUES (?, ?, ?, ?)');
foreach ([[1, 1, 'uno'], [2, 1, 'due'], [3, 3, 'sospeso']] as [$id, $event, $userid]) {
    $statement->bind_param('iiss', $id, $event, $userid, $hash);
    $statement->execute();
}
$db->query("INSERT INTO oggetto VALUES
    (1, 1, '000123', 'Baule', 'Una descrizione', 'Domanda?', 'Sì', 'No', 'Enigma', 'Soluzione', 'Premio'),
    (2, 2, '456', 'Altro', 'Altro evento', NULL, NULL, NULL, NULL, NULL, NULL),
    (3, 1, '789', 'Semplice', 'Nessuna opzione', NULL, NULL, NULL, NULL, NULL, NULL),
    (4, 1, '790', 'Frammento due', 'Secondo frammento', NULL, NULL, NULL, NULL, NULL, NULL),
    (5, 1, '791', 'Frammento tre', 'Terzo frammento', NULL, NULL, NULL, NULL, NULL, NULL)");
$db->query("INSERT INTO campo_evento VALUES
    (1, 1, 'Forza', 'N'), (2, 1, 'Magia', 'A'), (3, 1, 'Clan', 'L'),
    (4, 1, 'Assente', 'A'), (5, 2, 'Altro evento', 'A'),
    (6, 1, 'Coraggio opzionale', 'O'), (7, 1, 'Forza opzionale', 'O')");
$db->query("INSERT INTO valore_scheda VALUES
    (1, 1, 1, 'N', 3.0000, NULL), (1, 1, 2, 'A', NULL, NULL), (1, 1, 3, 'L', NULL, 7),
    (2, 1, 1, 'N', 5.0000, NULL), (2, 1, 4, 'A', NULL, NULL), (1, 2, 5, 'A', NULL, NULL),
    (1, 1, 6, 'O', 0.0000, NULL), (1, 1, 7, 'O', 5.0000, NULL)");
$db->query("INSERT INTO opzione_oggetto VALUES
    (1, 1, 1, 3, 'Soglia raggiunta'), (2, 1, 1, 4, 'Soglia non raggiunta'),
    (3, 1, 2, 1, 'Attributo presente'), (4, 1, 4, 1, 'Attributo assente'),
    (5, 1, 3, 7, 'Lista corrispondente'), (6, 1, 3, 8, 'Lista diversa'),
    (7, 1, 5, 1, 'Campo di altro evento'),
    (8, 1, 6, 0, 'Opzionale a zero'), (9, 1, 6, 1, 'Soglia opzionale non raggiunta'),
    (10, 1, 7, 4, 'Soglia opzionale raggiunta'), (11, 1, 7, 6, 'Soglia opzionale superiore')");
$db->query("INSERT INTO scansione (id_scheda, id_oggetto, esito, enigma_risolto, premio_enigma) VALUES
    (1, 1, '[{\"motivo\":\"Forza\",\"descrizione\":\"Soglia raggiunta\"}]', 1, 'Premio'),
    (2, 1, '[]', 0, NULL)");
$groupScenario = $_SERVER['HTTP_X_TEST_GROUP'] ?? '';
if ($groupScenario !== '') {
    $db->query("INSERT INTO gruppi_oggetti VALUES (1, 1, 'Il tesoro', 'Il tesoro è completo')");
    $db->query('INSERT INTO gruppi_oggetti_membri VALUES (1, 3), (1, 4), (1, 5)');
    $scanned = match ($groupScenario) {
        'first' => [],
        'one-3' => [3],
        'one-4' => [4],
        'two-34', 'history', 'history-deleted' => [3, 4],
        'two-35' => [3, 5],
        'completed' => [3, 4, 5],
        'other-sheet' => [],
        default => throw new RuntimeException('Scenario gruppo non valido'),
    };
    foreach ($scanned as $objectId) {
        $db->query("INSERT INTO scansione (id_scheda, id_oggetto, esito) VALUES (1, $objectId, '[]')");
    }
    if ($groupScenario === 'other-sheet') {
        $db->query("INSERT INTO scansione (id_scheda, id_oggetto, esito) VALUES (2, 3, '[]'), (2, 4, '[]')");
    }
    if (in_array($groupScenario, ['completed', 'history', 'history-deleted'], true)) {
        if ($groupScenario !== 'completed') {
            $db->query("INSERT INTO scansione (id_scheda, id_oggetto, esito) VALUES (1, 5, '[]')");
        }
        $db->query("INSERT INTO completamento_gruppo (id_scheda, id_gruppo, id_oggetto, nomegruppo, completamento)
            VALUES (1, 1, 5, 'Il tesoro', 'Il tesoro è completo')");
        if ($groupScenario === 'history-deleted') {
            $db->query('UPDATE completamento_gruppo SET id_gruppo = NULL');
            $db->query('DELETE FROM gruppi_oggetti_membri WHERE id_gruppo = 1');
            $db->query('DELETE FROM gruppi_oggetti WHERE id_gruppo = 1');
        }
    }
    if (isset($_SERVER['HTTP_X_TEST_VERIFY_GROUP'])) {
        register_shutdown_function(static function () use ($db): void {
            $result = $db->query('SELECT id_scheda, id_gruppo, id_oggetto, nomegruppo, completamento
                FROM completamento_gruppo WHERE id_scheda = 1 AND id_gruppo = 1')->fetch_assoc();
            $expected = $_SERVER['HTTP_X_TEST_VERIFY_GROUP'];
            $ok = $expected === 'none' ? !$result : $result
                && (int) $result['id_oggetto'] === (int) $expected
                && $result['nomegruppo'] === 'Il tesoro' && $result['completamento'] === 'Il tesoro è completo';
            error_log('TEST_GROUP_' . $expected . ($ok ? '_OK' : '_FAIL'));
        });
    }
}
if (($_SERVER['HTTP_X_TEST_ONHOLD'] ?? '') === '1') {
    $db->query("UPDATE evento SET status = 'onhold' WHERE id_evento = 1");
}
if (isset($_SERVER['HTTP_X_TEST_VERIFY_SCAN'])) {
    $objectId = (int) $_SERVER['HTTP_X_TEST_VERIFY_SCAN'];
    register_shutdown_function(static function () use ($db, $objectId): void {
        $result = $db->query("SELECT esito, enigma_risolto, premio_enigma FROM scansione
            WHERE id_scheda = 1 AND id_oggetto = $objectId")->fetch_assoc();
        $options = $result ? json_decode($result['esito'], true) : null;
        $ok = is_array($options) && (
            ($objectId === 1 && count($options) === 5 && (int) $result['enigma_risolto'] === 1
                && $result['premio_enigma'] === 'Premio')
            || ($objectId === 3 && $options === [] && (int) $result['enigma_risolto'] === 0)
        );
        error_log('TEST_SCAN_' . $objectId . ($ok ? '_OK' : '_FAIL'));
    });
}
if (isset($_SERVER['HTTP_X_TEST_VERIFY_ENIGMA'])) {
    register_shutdown_function(static function () use ($db): void {
        $result = $db->query('SELECT enigma_risolto, premio_enigma FROM scansione
            WHERE id_scheda = 2 AND id_oggetto = 1')->fetch_assoc();
        $ok = $result && (int) $result['enigma_risolto'] === 1 && $result['premio_enigma'] === 'Premio';
        error_log('TEST_ENIGMA' . ($ok ? '_OK' : '_FAIL'));
    });
}
