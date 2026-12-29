<?php
declare(strict_types=1);

$config = getenv('LUCIS_TEST_DB_CONFIG');
if (!$config || !is_file($config)) {
    throw new RuntimeException('LUCIS_TEST_DB_CONFIG non configurato');
}
require $config;
$db->query("CREATE TEMPORARY TABLE evento (id_evento INT UNSIGNED PRIMARY KEY, status ENUM('attivo', 'onhold') NOT NULL)");
$db->query("CREATE TEMPORARY TABLE scheda (
    id_scheda BIGINT UNSIGNED PRIMARY KEY,
    id_evento INT UNSIGNED NOT NULL,
    userid VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL,
    password_hash VARBINARY(255) NOT NULL,
    push_token VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL UNIQUE
)");
$db->query("INSERT INTO evento VALUES (1, 'attivo'), (2, 'onhold')");
if (($_SERVER['HTTP_X_TEST_ONHOLD'] ?? '') === '1') {
    $db->query("UPDATE evento SET status = 'onhold' WHERE id_evento = 1");
}
$hash = password_hash('password-test', PASSWORD_DEFAULT);
$statement = $db->prepare('INSERT INTO scheda (id_scheda, id_evento, userid, password_hash) VALUES (?, ?, ?, ?)');
foreach ([[1, 1, 'attivo'], [2, 2, 'sospeso'], [3, 1, 'duplicato'], [4, 2, 'duplicato']] as [$id, $event, $userid]) {
    $statement->bind_param('iiss', $id, $event, $userid, $hash);
    $statement->execute();
}
