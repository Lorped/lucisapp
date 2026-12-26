CREATE TABLE scansione (
    id_scheda BIGINT UNSIGNED NOT NULL,
    id_oggetto INT NOT NULL,
    data_scansione TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    esito JSON NOT NULL,
    enigma_risolto BOOLEAN NOT NULL DEFAULT FALSE,
    premio_enigma VARCHAR(1024) DEFAULT NULL,
    PRIMARY KEY (id_scheda, id_oggetto),
    CONSTRAINT fk_scansione_scheda FOREIGN KEY (id_scheda)
        REFERENCES scheda (id_scheda) ON DELETE CASCADE,
    CONSTRAINT fk_scansione_oggetto FOREIGN KEY (id_oggetto)
        REFERENCES oggetto (id_oggetto) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
