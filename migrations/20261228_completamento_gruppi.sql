CREATE TABLE completamento_gruppo (
    id_completamento BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_scheda BIGINT UNSIGNED NOT NULL,
    id_gruppo INT DEFAULT NULL,
    id_oggetto INT NOT NULL,
    nomegruppo VARCHAR(150) NOT NULL,
    completamento VARCHAR(1024) NOT NULL,
    PRIMARY KEY (id_completamento),
    UNIQUE KEY uq_completamento_scheda_gruppo (id_scheda, id_gruppo),
    KEY idx_completamento_scansione (id_scheda, id_oggetto),
    KEY idx_completamento_gruppo (id_gruppo),
    CONSTRAINT fk_completamento_scansione FOREIGN KEY (id_scheda, id_oggetto)
        REFERENCES scansione (id_scheda, id_oggetto) ON DELETE CASCADE,
    CONSTRAINT fk_completamento_gruppo FOREIGN KEY (id_gruppo)
        REFERENCES gruppi_oggetti (id_gruppo) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
