-- Dec 19 2026: France Galop reader is live. Sets client_module so the hourly runner pulls it when due.
-- Undo: UNDO_20261219_raw_france_galop.sql. Tables made by scripts/loaders/france_galop/load.py.
update pipeline.sources set client_module = 'france_galop' where slug = 'france_galop';
