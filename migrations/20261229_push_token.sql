ALTER TABLE scheda
    ADD COLUMN push_token VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
    ADD UNIQUE KEY uq_scheda_push_token (push_token);
