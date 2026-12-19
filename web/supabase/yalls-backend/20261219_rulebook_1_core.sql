-- Rulebook, part 1: one home for associations, producers, clubs, series and incentive programs, the links
-- between them and every event and horse, and their rules as typed lines with source, season and version.
-- Kinnon, Dec 19 2026 21:07 UTC: "are all the associations and producers and incentives rules in the database
-- and tagged ... and the full complex criss cross of how they all work and tie together ... and staying current".
-- Add-only: new schema rulebook; the two kind lists below only gain values. Undo: UNDO_20261219_rulebook.sql.

create schema if not exists rulebook;

-- ident.things and pipeline.alerts gain kinds (no row changes; old values stay valid).
alter table ident.things drop constraint things_kind_check, add constraint things_kind_check check (kind in
  ('horse', 'person', 'business', 'event', 'place', 'product', 'producer', 'registry',
   'association', 'program', 'organization'));
alter table pipeline.alerts drop constraint alerts_kind_check, add constraint alerts_kind_check check (kind in
  ('login_expired', 'blocked', 'zero_rows', 'row_drop', 'schema_drift', 'quality_failed', 'pages_skipped',
   'pull_failed', 'load_failed', 'timeout', 'runbook_missing', 'rule_changed', 'rule_page_gone'));

-- Every number, word list and pattern the rulebook uses. Admin Studio edits these; changes are logged.
create table rulebook.settings (
  key text primary key, value jsonb not null, note text not null,
  updated_by text not null default 'seed', updated_at timestamptz not null default now());

insert into rulebook.settings (key, value, note) values
  ('auto_link_min', '0.95', 'Links at or above this score count as confirmed; below it they show as suggested.'),
  ('score.exact_alias', '0.98', 'Score when a name or abbreviation matches a known alias exactly.'),
  ('score.slug_prefix', '0.96', 'Score when a program id starts with an association abbreviation.'),
  ('score.name_token', '0.90', 'Score when a program or event names an association abbreviation as a word.'),
  ('score.new_org', '0.80', 'Score for an organization first seen as a name on an event.'),
  ('score.horse_name_key', '0.85', 'Score for a horse-to-program link made through a unique name key.'),
  ('watch.every_days', '7', 'Days between checks of each association, program and rule page.'),
  ('watch.pages_per_run', '150', 'Most pages the watcher reads in one run.'),
  ('mentions.every_minutes', '60', 'A mention source is read again once this many minutes have passed.'),
  ('split_pattern', '",|/|;| & (?=[A-Z]{2,})"', 'How an organizer field holding several names is split.'),
  ('strip_words', '["inc", "llc", "ltd", "co", "the"]', 'Words dropped when names are compared.'),
  ('org_kind_patterns', '{
     "producer": "(production|productions|promotions|events|rodeo company|rodeo co|bucking bulls|cattle|stock contractor|enterprises|shootouts|produced)",
     "series": "(series|barrel race|barrel races|barrel racing|futurity|classic|incentive|jackpot|shootout|tour)",
     "club": "(club|church|riders|roundup|saddle club|4-h|posse)",
     "venue": "(arena|expo|fairgrounds|coliseum|event center|equestrian center|ranch)",
     "association": "(association|alliance|federation|society|council|league|circuit)"}',
   'Words that suggest what kind of organization a name is, checked in this order: producer, series, club, venue, association.'),
  ('abbrev_pattern', '"^[A-Z0-9.&-]{2,8}$"', 'A name written all in capitals like this (IPRA, S.W.B.R.A.) is taken as an association.'),
  ('rule_kind_patterns', '[
     ["late_fee", "(late fee|late entry|late nomination|penalty)"],
     ["refund", "(refund|draw out|scratch|sell your spot|rider change)"],
     ["nomination", "(nominat)"],
     ["enrollment", "(enrol|enroll|subscri|stallion fee|sire fee|stallion service)"],
     ["entry_fee", "(entry fee|entry:|entries|office fee|arena fee|stock charge|judge fee|fee)"],
     ["deadline", "(deadline|due |due:|postmark|no later than)"],
     ["eligibility", "(eligib|\\mage\\M|years old|\\mborn\\M|foaled|must be|cannot enter|qualif)"],
     ["payout", "(payout|payoff|pays|added money|purse|split|place|bonus|prize|jackpot|royalt)"],
     ["points", "(point|standing|counted|count toward)"],
     ["format", "(division|1d|2d|3d|4d|5d|go-round|go round|average|progressive|format)"]]',
   'Words that say what kind of rule a line is, checked in this order. A line that matches none is "other".'),
  ('currency_patterns', '{"EUR": "(€|\\meur\\M)", "AUD": "(\\maud\\M|\\ma\\$)", "CAD": "(\\mcad\\M|\\mc\\$)", "BRL": "(\\mr\\$|\\mbrl\\M)"}',
   'How a money amount''s currency is recognized; anything else is the program''s own currency or USD.'),
  ('program_currency', '{"abha_australia": "AUD", "italian_incentive_futurity_sire": "EUR", "royal_crown_canada": "CAD"}',
   'Currency of programs that pay outside the US, by program id; a "$" there is not US dollars.');

-- One row per association, producer, club, series organizer or other organization. thing_uuid is its id
-- everywhere (ident.things). merged_into keeps the id alive when two turn out to be the same.
create table rulebook.orgs (
  thing_uuid uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('association', 'producer', 'series', 'club', 'venue', 'company', 'unknown')),
  name text not null, abbrev text, website text, country text, disciplines text[] not null default '{}',
  equine_association_id bigint unique, status text not null default 'suggested'
    check (status in ('confirmed', 'suggested', 'rejected')),
  kind_score numeric not null default 0.8, merged_into uuid references rulebook.orgs (thing_uuid),
  origin text not null, created_at timestamptz not null default now(), updated_by text not null default 'seed',
  updated_at timestamptz not null default now());
create index on rulebook.orgs (lower(name));

-- One row per program: incentive, futurity, stallion program, breeders series, stakes, sale or season.
create table rulebook.programs (
  thing_uuid uuid primary key default gen_random_uuid(), slug text not null unique, name text not null,
  kind text not null, website text, currency text, equine_program_id bigint unique, barrel_slug text unique,
  status text not null default 'confirmed' check (status in ('confirmed', 'suggested', 'rejected')),
  merged_into uuid references rulebook.programs (thing_uuid), origin text not null,
  created_at timestamptz not null default now(), updated_by text not null default 'seed',
  updated_at timestamptz not null default now());

-- Every spelling seen for an org or program, so the next load links itself.
create table rulebook.aliases (
  alias_norm text not null, target_kind text not null check (target_kind in ('org', 'program')),
  thing_uuid uuid not null, alias_raw text not null, method text not null, score numeric not null,
  created_at timestamptz not null default now(), primary key (alias_norm, target_kind, thing_uuid));
create index on rulebook.aliases (thing_uuid);

-- The criss-cross: who runs, sanctions, produces, counts toward or enrolls in what. A subject is a thing
-- (horse, event, program, org) or a source row (row_uuid of the row that said so).
create table rulebook.links (
  id bigint generated always as identity primary key,
  subject_uuid uuid not null, subject_table text not null,
  rel text not null check (rel in ('run_by', 'sanctioned_by', 'organized_by', 'produced_by', 'part_of_program',
    'enrolled_in', 'nominated_to', 'paid_in', 'counts_toward', 'affiliate_of', 'held_at')),
  object_uuid uuid not null, score numeric not null, method text not null, evidence text,
  season text not null default '', valid_from date, valid_to date,
  status text not null default 'auto' check (status in ('auto', 'confirmed', 'rejected')),
  decided_by text, decided_at timestamptz, created_at timestamptz not null default now(),
  unique (subject_uuid, rel, object_uuid, season));
create index on rulebook.links (object_uuid, rel);

-- Rules as typed lines. One row per distinct rule text per program; a changed text is a new version and the
-- old one gets valid_to. params holds anything structured (season rules, payout tables).
create table rulebook.rules (
  rule_uuid uuid primary key default gen_random_uuid(),
  program_uuid uuid references rulebook.programs (thing_uuid), org_uuid uuid references rulebook.orgs (thing_uuid),
  rule_kind text not null, season_year int, season_label text, title text not null, amount numeric,
  amount_text text, currency text, due_text text, due_date date, detail text, params jsonb not null default '{}',
  source_url text, origin_table text not null, origin_row uuid, content_hash text not null,
  version int not null default 1, first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(), valid_to timestamptz,
  unique nulls not distinct (program_uuid, org_uuid, content_hash));
create index on rulebook.rules (program_uuid, season_year);
create index on rulebook.rules (org_uuid, season_year);

-- Every change the rulebook sees: new rule, rule gone, page changed. Admin Studio shows this as a feed.
create table rulebook.changes (
  id bigint generated always as identity primary key, kind text not null, thing_uuid uuid, rule_uuid uuid,
  url text, detail text not null, seen_at timestamptz not null default now(), reviewed_by text, reviewed_at timestamptz);

-- Where organizer, association and producer names appear on events. A new source is a new row, not new code.
-- Column entries are SQL expressions on the source row (so extra->>'association' works); only admins edit them.
-- Sources run in rank order, so a source with producer ids teaches aliases before the name-only sources run.
create table rulebook.mention_sources (
  source_table text primary key, row_key text not null default 'row_uuid', event_thing_home text,
  event_thing_key text, organizer_column text, association_column text, producer_column text,
  producer_id_column text, prefix_column text, rank int not null default 100, active boolean not null default true,
  last_refreshed_at timestamptz, last_result jsonb,
  updated_by text not null default 'seed', updated_at timestamptz not null default now());

insert into rulebook.mention_sources (source_table, event_thing_home, event_thing_key, organizer_column,
  association_column, producer_column, producer_id_column, prefix_column, rank) values
  ('raw.events', null, null, 'association', null, null, 'producer_id', null, 10),
  ('raw.tdc_events', null, null, 'association', null, 'producer', null, null, 20),
  ('raw.saddlebook_events', null, null, null, null, 'producer', null, null, 30),
  ('barrel_db.event_details', null, null, null, null, 'producer', null, null, 40),
  ('roping_db.jackpot_events', null, null, null, 'association', 'producer', null, null, 50),
  ('equine_db.events', 'equine_db.events', 'id', null, 'extra->>''association''', null, null, 'source_key', 60);

-- Events that come from an association's own system belong to that association (an event with a PRCA rodeo
-- id is a PRCA rodeo). Matched through ident.source_ids.
create table rulebook.system_orgs (
  system text primary key, org_abbrev text not null, note text,
  updated_by text not null default 'seed', updated_at timestamptz not null default now());
insert into rulebook.system_orgs (system, org_abbrev, note) values
  ('prca_rodeo', 'PRCA', 'PRCA rodeo id'), ('wpra_listing', 'WPRA', 'WPRA results listing');

-- Pages that hold rules or programs. The watcher reads each one on its schedule and records what it saw.
create table rulebook.watch_pages (
  url text primary key, thing_uuid uuid, why text not null, last_hash text, last_status int,
  last_checked timestamptz, last_changed timestamptz, next_check timestamptz not null default now(),
  active boolean not null default true, created_at timestamptz not null default now());
create table rulebook.page_checks (
  id bigint generated always as identity primary key, url text not null, checked_at timestamptz not null,
  http_status int, content_hash text, text_bytes int, excerpt text, processed_at timestamptz);
create index on rulebook.page_checks (processed_at) where processed_at is null;

-- Associations every source names but the old list lacked (checked Dec 19 2026). More arrive through
-- refresh_mentions as suggested orgs. Websites only where the rule pages already in the database use them.
create table rulebook.seed_orgs (abbrev text primary key, name text not null, kind text not null, website text);
insert into rulebook.seed_orgs values
  ('WPRA', 'Women''s Professional Rodeo Association', 'association', 'https://wpra.com'),
  ('PRCA', 'Professional Rodeo Cowboys Association', 'association', 'https://www.prorodeo.com'),
  ('BFA', 'Barrel Futurities of America', 'association', null),
  ('BBR', 'Better Barrel Races', 'association', null),
  ('USTRC', 'United States Team Roping Championships', 'association', null),
  ('WSTR', 'World Series of Team Roping', 'association', null);

-- The rulebook's two home tables, so ident.thing_of and the UUID lookups find them.
insert into ident.home_tables (home_table, kind, key_column, label_column, system) values
  ('rulebook.orgs', 'organization', 'thing_uuid', 'name', 'rulebook'),
  ('rulebook.programs', 'program', 'thing_uuid', 'name', 'rulebook')
on conflict do nothing;
