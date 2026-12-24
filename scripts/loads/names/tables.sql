-- The empty tables names_test.py builds: the parts of yalls-backend the cleanup reads. scratch.py fills in :cols and :names.
create schema horsegpt_read; create schema pipeline; create schema barrel_db; create schema prca_db; create schema equine_db;
create schema raw; create schema cron; create schema extensions;
create extension pg_trgm; create extension pgcrypto schema extensions;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (a, b, c)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create function cron.unschedule(a text) returns boolean language sql as $$ delete from cron.job where jobname = a returning true $$;
create table pipeline.settings (key text primary key, value numeric not null, note text, row_uuid uuid default gen_random_uuid());
create table pipeline.sources (slug text primary key, name text not null, url text not null, kind text not null, login text not null,
  rank integer not null, repull_every interval not null, enabled boolean not null default true, fields_wanted text not null, client_module text, note text);
create table pipeline.load_runs (source_slug text not null references pipeline.sources(slug));
create table horsegpt_read.access (key_hash text, can_admin boolean);
insert into horsegpt_read.access values (encode(extensions.digest('k', 'sha256'), 'hex'), false),
  (encode(extensions.digest('admin', 'sha256'), 'hex'), true);
create table barrel_db.results (:cols, points numeric, pulled_at timestamptz, row_uuid uuid default gen_random_uuid());
create view barrel_db.results_money as select :names from barrel_db.results where dup_reason is null;
create table barrel_db.horses (horse_key text, horse_name text, sire text, dam text, results bigint, usd_won numeric, breed text, dob text, riders bigint);
create table barrel_db.riders (rider_key text, rider_name text, hometown text, results bigint, usd_won numeric);
create table prca_db.rodeos (rodeo_id text, season int, name text, city text, state text, start_date date, end_date date);
create table prca_db.event_codes (code text, event text, timed boolean);
create table prca_db.history_results (season int, rodeo_id text, event_code text, go_round text, place text, contestant_id text,
  contestant_name text, mark numeric, money numeric);
create table prca_db.runs (season int, event_code text, rodeo_id text, go_round text, contestant_id text, contestant_name text,
  mark numeric, place text, payoff_grid numeric, ride_timestamp text);
create table prca_db.api_contestants (contestant_id text, contestant_name text, hometown text);
create type equine_db.st as enum ('ok', 'rejected');
create table equine_db.events (id bigint, name text, start_date date, end_date date, city text, state text, venue text, year int,
  discipline_ids text[], total_paid numeric, source_url text, status equine_db.st default 'ok');
create table equine_db.horses (id bigint, name text, name_norm text, breed text, foal_year int, sire_name text, dam_name text, merged_into bigint);
create table equine_db.people (id bigint, display_name text, name_norm text, state text, country text, merged_into bigint);
create table equine_db.results (id bigserial, horse_id bigint, rider_id bigint, event_id bigint, event_class_id bigint, discipline_id text,
  source_id bigint, extra jsonb, place_raw text, place int, time_sec numeric, score numeric, payout numeric, horse_name_raw text,
  rider_name_raw text, sire_name_raw text, source_url text, status equine_db.st default 'ok', row_type text);
create table equine_db.event_classes (id bigint, class_name_raw text);
create table equine_db.disciplines (id text, name text, family text, status equine_db.st default 'ok', merged_into text);
create table equine_db.sources (id bigint, name text);
create table raw.wpra_results (wpra_rodeo_id text, rodeo_label text, start_date text, class_name text);
create table raw.events (event_id text, platform text, name text, venue text, city text, state text, start_date text, producer_name text,
  scraped_at text, venue_address text, arena text, association text, end_date text, total_entries int, added_money numeric, entry_fee_raw text,
  total_paid_out numeric, num_classes int, results_source_url text, source_url text);
-- what the board rebuild reads and writes
create table horsegpt_read.leaderboards (board text, season int, rank int, kind text not null, src text not null, ref text, name text not null, detail text,
  money numeric, results bigint, primary key (board, season, rank));
create table horsegpt_read.wpra_season_money (season int, rider_norm text, rider text, money numeric, results bigint, official_rank int, official_money numeric,
  primary key (season, rider_norm));
create table horsegpt_read.season_rules (assoc text, exclude_class_regex text, unplaced_counts_regex text);
create function horsegpt_read.season_for(a text, d date, l text, k text) returns int language sql stable as $$ select extract(year from d)::int $$;
create table horsegpt_read.discipline_counts (discipline_id text, name text, family text, results bigint, events bigint, first_year int, last_year int);
create table barrel_db.wpra_placings (rodeo_label text, start_date text, sanction_kind text, class_name text, place text, rider text, rider_norm text, payoff numeric);
create table barrel_db.wpra_world_standings (season int, rank int, name text, rider_norm text, hometown text, money numeric);
create table prca_db.world_standings (season int, event_code text, rank int, contestant_id text, contestant_name text, hometown text, earnings numeric);
create table horsegpt_read.barrel_events (event_ref text, name text, start_date date, city text, state text, platform text, results bigint,
  money numeric, source_url text);
create table horsegpt_read.ent_person (slug text primary key, name text, name_norm text, roles text[], city text, state text, results int,
  money numeric, horses int, sources jsonb);
create table horsegpt_read.ent_horse (slug text primary key, name text, name_norm text, sex text, breed text, foal_year int, color text,
  sire_slug text, dam_slug text, sire_name text, dam_name text, dam_sire_name text, sire_source text, breeder_slug text, results int,
  money numeric, sales int, offspring int default 0, is_sire boolean default false, is_dam boolean default false,
  sources jsonb default '{}', first_year int, last_year int);
create table horsegpt_read.ent_horse_person (horse_slug text, person_slug text, role text, n int, first_date date, last_date date);
create table horsegpt_read.ent_nick (nick text primary key, formal text not null);
insert into horsegpt_read.ent_nick values ('bob', 'robert'), ('sam', 'samuel');
create table horsegpt_read.ent_maybe_same (kind text not null, slug_a text not null, slug_b text not null, reason text not null,
  score numeric(3,2) not null, status text not null default 'open', decided_by text, decided_at timestamptz, note text,
  created_at timestamptz not null default now(), primary key (kind, slug_a, slug_b));
create table horsegpt_read.claim_contacts (name_norm text not null, state text, phone10 text, email text, source text not null, source_ref text);
