-- Add-only (Dec 19 2026): the data pipeline's own tables in yalls-backend, so the pipeline is rules in the
-- database, not code. Layers stay raw (raw.*) -> clean (barrel_db, equine_db, prca_db, roping_db) -> merged
-- (horsegpt_read.ent_*). New schema and tables only, plus one nullable pulled_at column on barrel_db.results.
-- Undo: UNDO_20261219_pipeline_schema.sql.

create schema if not exists pipeline;

-- 1) Every site with its re-pull schedule (edit repull_every / enabled here, later from Admin Studio).
create table pipeline.sources (
  slug text primary key, name text not null, url text not null, kind text not null,
  login text not null check (login in ('none', 'own')), rank integer not null,
  repull_every interval not null, enabled boolean not null default true,
  fields_wanted text not null, client_module text, last_pulled_at timestamptz,
  next_pull_at timestamptz not null default now(), note text, updated_at timestamptz not null default now());

-- 2) Every load, with row counts before and after.
create table pipeline.load_runs (
  id bigint generated always as identity primary key, source_slug text not null references pipeline.sources(slug),
  target_table text not null, started_at timestamptz not null default now(), finished_at timestamptz,
  rows_before bigint, rows_after bigint, rows_added bigint, status text not null default 'running'
  check (status in ('running', 'ok', 'failed', 'checks_failed')), note text);

-- 3) Quality rules (the database is the rules) and each load's results.
create table pipeline.quality_rules (
  id bigint generated always as identity primary key, source_slug text references pipeline.sources(slug),
  field text not null, min_fill_pct numeric not null default 90 check (min_fill_pct between 0 and 100),
  valid_pattern text, note text, unique nulls not distinct (source_slug, field));

create table pipeline.quality_results (
  id bigint generated always as identity primary key, load_run_id bigint references pipeline.load_runs(id),
  target_table text not null, field text not null, rows_checked bigint not null, rows_missing bigint not null,
  rows_bad bigint not null default 0, pct_filled numeric not null, min_fill_pct numeric not null,
  passed boolean not null, checked_at timestamptz not null default now());

-- 4) Match scores. Sure matches link on their own; unsure ones wait on the Admin Studio review list.
create table pipeline.settings (key text primary key, value numeric not null, note text);
insert into pipeline.settings (key, value, note) values
  ('match_auto_link_min', 0.95, 'score at or above this links without review'),
  ('match_review_min', 0.50, 'score at or above this (and below auto) goes to the review list; below is dropped');

create table pipeline.match_candidates (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('horse', 'person', 'event', 'business')),
  left_ref text not null, right_ref text not null, score numeric not null check (score between 0 and 1),
  method text not null, status text not null default 'review'
  check (status in ('auto_linked', 'review', 'accepted', 'rejected')),
  reviewed_by text, reviewed_at timestamptz, created_at timestamptz not null default now(),
  unique (kind, left_ref, right_ref));
create index match_candidates_review on pipeline.match_candidates (kind, status) where status = 'review';

-- Source and pulled-at date on every fact.
alter table barrel_db.results add column if not exists pulled_at timestamptz;
update barrel_db.results set pulled_at = '2026-11-22' where source_view = 'saddlebook_full' and pulled_at is null;
update barrel_db.results set pulled_at = '2026-11-20' where source_view = 'nbha_show_results' and pulled_at is null;

insert into pipeline.sources (slug, name, url, kind, login, rank, repull_every, fields_wanted) values
  ('saddlebook', 'SaddleBook', 'https://www.saddlebook.com', 'barrel entry + results', 'none', 1, interval '1 day', 'events, courses, scoreboards, entries, draws'),
  ('barrelentrypro', 'BarrelEntryPro', 'https://barrelentrypro.com', 'barrel entry + results', 'none', 2, interval '1 day', 'events, entries, draws, results, payouts'),
  ('better_barrel_races', 'Better Barrel Races', 'https://www.betterbarrelraces.com', 'barrel results + standings', 'own', 3, interval '7 days', 'results, standings, member horses'),
  ('nbha', 'NBHA', 'https://nbha.com', 'barrel association results', 'none', 4, interval '7 days', 'show results, district results, world show'),
  ('wpra', 'WPRA', 'https://www.wpra.com', 'pro rodeo results + standings', 'none', 5, interval '7 days', 'new results, standings, entries'),
  ('prca_prorodeo', 'PRCA ProRodeo', 'https://www.prorodeo.com', 'pro rodeo entries + results', 'none', 6, interval '7 days', 'daysheets, entries, results, standings'),
  ('ebarrelracing', 'eBarrelRacing', 'https://www.ebarrelracing.com', 'barrel entry + results', 'none', 7, interval '1 day', 'new events, results'),
  ('nextgen', 'NextGen', 'https://www.nextgenbarrelracing.com', 'barrel entry + results', 'none', 8, interval '1 day', 'events, results'),
  ('stockyard', 'Stockyard', 'https://stockyard.com', 'barrel entry + results', 'none', 9, interval '1 day', 'events, results'),
  ('rodeoready', 'RodeoReady', 'https://rodeoready.com', 'rodeo + barrel entry app', 'own', 10, interval '1 day', 'events, entries, draws, results'),
  ('myentryform', 'MyEntryForm', 'https://myentryform.com', 'horse show + barrel entry app', 'own', 11, interval '1 day', 'events, entries, results'),
  ('barrel_racing_app', 'Barrel Racing App', 'https://www.barrel-racing.app', 'barrel entry app', 'own', 12, interval '1 day', 'events, entries, results'),
  ('barrelconnect', 'BarrelConnect', 'https://barrelconnect.pro', 'barrel entry app', 'own', 13, interval '1 day', 'events, results'),
  ('dally_d', 'Dally''d', 'https://www.dallyd.com', 'rodeo entry app', 'own', 14, interval '1 day', 'events, entries, results'),
  ('rodeoproducer', 'RodeoProducer', 'https://rodeoproducer.com', 'rodeo entry software', 'own', 15, interval '1 day', 'events, results'),
  ('arena_management_software', 'Arena Management Software', 'http://www.arenamanagementsoftware.com', 'live results (barrels, roping, sorting)', 'none', 16, interval '7 days', 'live results'),
  ('rodeosystem', 'RodeoSystem', 'https://www.rodeosystem.com', 'rodeo entry + results', 'none', 17, interval '1 day', 'new results'),
  ('sportentry', 'SportEntry', 'https://www.sportentry.com', 'youth rodeo entry + results', 'none', 18, interval '1 day', 'new results'),
  ('world_series_of_team_roping', 'World Series of Team Roping', 'https://wstr.com', 'team roping entry + results', 'own', 19, interval '1 day', 'results, classifications'),
  ('ustrc', 'USTRC', 'https://www.ustrc.com', 'team roping entry + results', 'own', 20, interval '1 day', 'results, numbers'),
  ('equi_stat', 'Equi-Stat', 'https://www.equistat.com', 'paid earnings database (all western)', 'own', 21, interval '30 days', 'horse and rider earnings'),
  ('aqha_records', 'AQHA records', 'https://www.aqha.com', 'breed registry records', 'own', 22, interval '30 days', 'horse records, show points'),
  ('nrha', 'NRHA', 'https://nrha.com', 'reining results + earnings', 'own', 23, interval '7 days', 'new results, earnings'),
  ('ncha', 'NCHA', 'https://www.nchacutting.com', 'cutting results + earnings', 'own', 24, interval '7 days', 'new results, earnings'),
  ('nrcha', 'NRCHA', 'https://www.nrcha.com', 'cow horse results', 'none', 25, interval '7 days', 'new results'),
  ('horseshowsonline', 'HorseShowsOnline', 'https://www.horseshowsonline.com', 'horse show entries + live scoring', 'none', 26, interval '7 days', 'shows, classes, live scores'),
  ('horse_show_office', 'Horse Show Office', 'https://www.horseshowoffice.com', 'horse show entries + results', 'none', 27, interval '7 days', 'shows, results'),
  ('showgroundslive', 'ShowGroundsLive', 'https://www.showgroundslive.com', 'hunter/jumper entries + results', 'none', 28, interval '7 days', 'shows, results'),
  ('usef_results', 'USEF results', 'https://www.usef.org', 'English sport results + horse records', 'own', 29, interval '7 days', 'results, horse records'),
  ('equibase', 'Equibase', 'https://www.equibase.com', 'racing results + entries', 'none', 30, interval '7 days', 'entries, results'),
  ('allbreed_pedigree', 'AllBreed Pedigree', 'https://www.allbreedpedigree.com', 'pedigrees', 'own', 31, interval '30 days', 'new pedigrees');

-- Fields every results load should carry (Kinnon, Dec 19 17:10). Per-site rules can override.
insert into pipeline.quality_rules (source_slug, field, min_fill_pct, note) values
  (null, 'event_name', 99, 'every run names its event'), (null, 'event_date', 95, null),
  (null, 'rider_name', 98, null), (null, 'horse_name', 95, null), (null, 'source_url', 100, 'source on every fact'),
  (null, 'pulled_at', 100, 'pulled-at date on every fact'), (null, 'city', 80, 'location'),
  (null, 'producer', 80, 'event producer'), (null, 'time_sec', 70, 'timed events'),
  (null, 'owner', 30, 'barn / owner where the site shows it'), (null, 'horse_reg_no', 30, 'registration where shown');

-- Current pedigree links become scored matches; names shared by exactly 2 horses (score 0.5) wait for review.
insert into pipeline.match_candidates (kind, left_ref, right_ref, score, method, status)
select 'horse', 'barrel:' || horse_key, 'ent_horse:' || ent_horse_slug, 1.0, match_method, 'auto_linked'
from barrel_db.horse_pedigree_links;

insert into pipeline.match_candidates (kind, left_ref, right_ref, score, method, status)
select 'horse', 'barrel:' || k.horse_key, 'ent_horse:' || h.slug, round(1.0 / u.n, 2),
       'same name, ' || u.n || ' merged horses share it', 'review'
from (select distinct horse_key from barrel_db.results
      where source_view in ('saddlebook_full', 'nbha_show_results') and horse_key is not null) k
join (select replace(name_norm, ' ', '') sq, count(*) n from horsegpt_read.ent_horse group by 1
      having count(*) = 2) u on u.sq = replace(k.horse_key, ' ', '')
join horsegpt_read.ent_horse h on replace(h.name_norm, ' ', '') = u.sq
on conflict do nothing;
