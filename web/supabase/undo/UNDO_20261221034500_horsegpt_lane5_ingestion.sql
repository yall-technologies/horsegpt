-- Undo Lane 5 ingestion.
drop function if exists horsegpt.ingest_tick(text);
drop table if exists horsegpt.three_way_jobs;
drop table if exists horsegpt.ingest_runs;
drop table if exists horsegpt.ingest_scrapers;
