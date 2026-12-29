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
    nome_personaggio VARCHAR(150) NOT NULL, userid VARCHAR(100) NOT NULL, password_hash VARBINARY(255) NOT NULL
)");
$db->query("CREATE TEMPORARY TABLE campo_evento (
    id_campo INT UNSIGNED PRIMARY KEY, id_evento INT UNSIGNED NOT NULL,
    nome VARCHAR(100) NOT NULL, tipo CHAR(1) NOT NULL, posizione INT UNSIGNED NOT NULL
)");
$db->query("CREATE TEMPORARY TABLE valore_scheda (
    id_scheda BIGINT UNSIGNED NOT NULL, id_evento INT UNSIGNED NOT NULL, id_campo INT UNSIGNED NOT NULL,
    tipo CHAR(1) NOT NULL, valore_numerico INT, id_opzione INT UNSIGNED
)");
$db->query("CREATE TEMPORARY TABLE opzione_campo (
    id_campo INT UNSIGNED NOT NULL, id_opzione INT UNSIGNED NOT NULL, etichetta VARCHAR(150) NOT NULL
)");
$db->query("INSERT INTO evento VALUES (1, 'attivo'), (2, 'attivo'), (3, 'attivo')");
$hash = password_hash('password-test', PASSWORD_DEFAULT);
$statement = $db->prepare('INSERT INTO scheda VALUES (?, ?, ?, ?, ?)');
foreach ([[1, 1, 'Aria', 'uno'], [2, 1, 'Boreas', 'due'], [3, 2, 'Altro', 'altro'], [4, 3, 'Vuoto', 'vuoto']]
    as [$id, $event, $name, $userid]) {
    $statement->bind_param('iisss', $id, $event, $name, $userid, $hash);
    $statement->execute();
}
$db->query("INSERT INTO campo_evento VALUES
    (1, 1, 'Forza', 'N', 2), (2, 1, 'Magia', 'A', 1), (3, 1, 'Coraggio', 'A', 3),
    (4, 1, 'Clan', 'L', 4), (5, 1, 'Destrezza', 'N', 5), (6, 1, 'Gilda', 'L', 6),
    (7, 2, 'Altro evento', 'A', 1), (8, 1, 'Coraggio opzionale', 'O', 7),
    (9, 1, 'Fortuna opzionale', 'O', 8)");
$db->query("INSERT INTO valore_scheda VALUES
    (1, 1, 1, 'N', 0, NULL), (1, 1, 2, 'A', NULL, NULL), (1, 1, 4, 'L', NULL, 7),
    (2, 1, 1, 'N', 5, NULL), (2, 1, 3, 'A', NULL, NULL), (3, 2, 7, 'A', NULL, NULL),
    (1, 1, 8, 'O', 0, NULL)");
$db->query("INSERT INTO opzione_campo VALUES (4, 7, 'Lupi'), (6, 7, 'Altra lista')");
if (($_SERVER['HTTP_X_TEST_ONHOLD'] ?? '') === '1') {
    $db->query("UPDATE evento SET status = 'onhold' WHERE id_evento = 1");
}
