-- Name cleanup, part 1 (Dec 23 2026): settings, word lists and the tables that hold joins, joint names, placeholders and event details.
-- Adds only. No source row and no ent_* row is ever changed: this is a layer the readers look through, so every join can be undone.
-- Undo: UNDO_20261223_names.sql.
-- The live text of every function this change replaces, saved before anything else, so the undo puts back exactly what was there.
create table if not exists horsegpt_read.ent_fn_before (
  id uuid primary key default gen_random_uuid(), fn text not null unique, def text not null, saved_at timestamptz not null default now());
alter table horsegpt_read.ent_fn_before enable row level security;
revoke all on horsegpt_read.ent_fn_before from public, anon, authenticated;
insert into horsegpt_read.ent_fn_before (fn, def)
select p.oid::regprocedure::text, pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where (n.nspname, p.proname) in (('public', 'horsegpt_entity_person'), ('public', 'horsegpt_entity_horse'), ('public', 'horsegpt_entity_person_horses'),
  ('public', 'horsegpt_entity_horse_people'), ('public', 'horsegpt_entity_maybe_same'), ('public', 'horsegpt_entity_maybe_same_decide'),
  ('public', 'horsegpt_entity_search'), ('public', 'horsegpt_results_for'), ('public', 'horsegpt_results_find'), ('public', 'horsegpt_event_get'),
  ('public', 'horsegpt_event_results'), ('public', 'horsegpt_events_find'), ('horsegpt_read', 'refresh_summaries'))
  and to_regclass('horsegpt_read.ent_join') is null
on conflict (fn) do nothing;

insert into pipeline.settings (key, value, note) values
  ('names_join_on', 1, 'names: 1 = join proven duplicates each night, 0 = only suggest'),
  ('names_min_checks', 10, 'names: this many of the same checks (same event state, same dollars, same dates) prove one person'),
  ('names_suggest_checks', 3, 'names: this many of the same checks put a pair on the review list'),
  ('names_check_days_before', 10, 'names: a check may be dated this many days before the rodeo starts'),
  ('names_check_days_after', 14, 'names: a check may be dated this many days after the rodeo starts'),
  ('names_horse_people_max', 40, 'names: a horse name tied to more people than this is too common to prove anything'),
  ('names_key_group_max', 8, 'names: skip first + last names shared by more pages than this (too many strangers)'),
  ('names_drop_stop_pct', 10, 'names: stop the run if it would take back more than this % of the joins (a bad load, not real change)')
on conflict (key) do nothing;

-- Word lists. "word" is a pattern matched against the cleaned lower-case name (ent_norm), except name_marker, which reads the raw name.
create table if not exists horsegpt_read.ent_word (
  id uuid primary key default gen_random_uuid(),
  list text not null check (list in ('placeholder_horse', 'name_marker', 'business', 'shared_nick')),
  word text not null, is_on boolean not null default true, note text,
  created_at timestamptz not null default now(), unique (list, word));
insert into horsegpt_read.ent_word (list, word, note) values
  ('placeholder_horse', '(new |young |my )?horse( ?([0-9]{1,3}|[a-d]|d[1-5]|one|two|three|four|five|name))?', 'Horse 1, horse2, my horse'),
  ('placeholder_horse', 'h[1-9]', 'h1, h2'),
  ('placeholder_horse', '[0-9]{1,3}', 'only a number'),
  ('placeholder_horse', 'test( ?[0-9]{1,2})?', 'test 1'),
  ('placeholder_horse', '(no|same|unnamed|unknown)( horse| name)?', null),
  ('placeholder_horse', 'n ?a|none|nada|nr|tb[adn]|htbn|to be named|x|open|sub|substitute', null),
  ('placeholder_horse', 'pony( ?[0-9]{1,2})?|mare|gelding|stud|colt|filly', 'a kind of horse, not a name'),
  ('placeholder_horse', 'bay|sorrel|gr[ae]y|black|roan|palomino|buckskin', 'a color, not a name'),
  ('name_marker', '\s*\((q|tie|tied|dq|sc)\)\s*$', 'result note after the name'),
  ('name_marker', '^(round|rd|go)\s+(one|two|three|four|[0-9]+)\s*[-–—:]\s*', 'round note before the name'),
  ('name_marker', '^buy\s*-?\s*back\s*[-–—:]\s*', 'buy-back note before the name'),
  ('name_marker', '^[0-9]{1,3}\.\s+', 'place number before the name'),
  ('business', 'llc|inc|ltd|lp|llp|corp|co|company|pty', null),
  ('business', 'ranch(es)?|farms?|stables?|stud|racing|estate|trust|syndicate|partners|partnership|cattle|livestock|equine|enterprises|arabians|thoroughbreds|bloodstock|family|et al|horses|quarter horses|performance horses|services|university|college|association', null),
  ('shared_nick', 'chris|pat|sam|alex|terry|jackie|charlie|nick|sandy|jamie|andy|drew|ronnie|bobby|billy|danny|joey', 'a short name both men and women use, so it needs a person to check')
on conflict (list, word) do nothing;

create table if not exists horsegpt_read.ent_pair_proof (
  id uuid primary key default gen_random_uuid(),
  slug_a text not null, slug_b text not null, horses int not null default 0, checks int not null default 0,
  horse_names text[], years int[], proven boolean not null default false, held_back text,
  checked_at timestamptz not null default now(), unique (slug_a, slug_b), check (slug_a < slug_b));
create index if not exists ent_pair_proof_b on horsegpt_read.ent_pair_proof (slug_b);

create table if not exists horsegpt_read.ent_join (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique, name text not null, main_slug text not null, hub_slug text not null,
  reason text not null, horses int not null default 0, checks int not null default 0, first_year int, last_year int,
  status text not null default 'joined' check (status in ('joined', 'undone', 'dropped')),
  changed_by text not null default 'nightly', changed_at timestamptz not null default now(), check (slug <> main_slug));
create index if not exists ent_join_main on horsegpt_read.ent_join (main_slug) where status = 'joined';

-- Every join, undo and drop, with the row before and after. Rows are only ever added.
create table if not exists horsegpt_read.ent_join_log (
  id uuid primary key default gen_random_uuid(), at timestamptz not null default now(), run_id uuid,
  action text not null, slug text, main_slug text, actor text not null, before jsonb, after jsonb, note text);
create index if not exists ent_join_log_slug on horsegpt_read.ent_join_log (slug, at desc);

-- "Ann & Bo Example" is two people: links to each person's page, never a join.
create table if not exists horsegpt_read.ent_part (
  id uuid primary key default gen_random_uuid(), joint_slug text not null, part_slug text not null, part_name text not null,
  same_horse boolean not null default false, unique (joint_slug, part_slug));
create index if not exists ent_part_part on horsegpt_read.ent_part (part_slug);

create table if not exists horsegpt_read.ent_placeholder (
  id uuid primary key default gen_random_uuid(), name_norm text not null unique, slugs text[] not null default '{}',
  runs int not null default 0, is_on boolean not null default true, note text, found_at timestamptz not null default now());

-- Event details: pages made from name + date where the source gave no event number, and names, producers and venues from the event lists.
create table if not exists horsegpt_read.ent_event (
  id uuid primary key default gen_random_uuid(), event_ref text not null unique, made boolean not null default false,
  raw_name text, raw_date text, name text, start_date date, city text, state text, venue text, producer text,
  platform text, results bigint, money numeric, source_url text, wpra_id text);
create index if not exists ent_event_producer on horsegpt_read.ent_event (lower(producer)) where producer is not null;
create index if not exists ent_event_venue on horsegpt_read.ent_event (lower(venue)) where venue is not null;

-- WPRA's own event pages (name, producer, arena, ground rules), one row per WPRA event number. Filled by scripts/loads/wpra_events.
create table if not exists raw.wpra_events (
  row_uuid uuid primary key default gen_random_uuid(), wpra_id text not null unique, name text, kind text, start_date date, end_date date,
  city text, state text, venue text, address text, producer text, stock_contractor text,
  details jsonb not null default '[]', files jsonb not null default '[]', source_url text not null, pulled_at timestamptz not null default now());
-- Which WPRA event number a results line belongs to. The first load dropped the number; town + dates + class finds it again.
create table if not exists horsegpt_read.ent_wpra_class (
  id uuid primary key default gen_random_uuid(), raw_name text not null, raw_date text not null, class_name text not null, wpra_id text not null,
  unique (raw_name, raw_date, class_name));
create index if not exists ent_wpra_class_id on horsegpt_read.ent_wpra_class (wpra_id);

alter table horsegpt_read.ent_maybe_same add column if not exists ai_says text check (ai_says in ('same', 'different', 'unsure'));
alter table horsegpt_read.ent_maybe_same add column if not exists ai_why text;
alter table horsegpt_read.ent_maybe_same add column if not exists ai_at timestamptz;

alter table horsegpt_read.ent_word enable row level security;
alter table horsegpt_read.ent_pair_proof enable row level security;
alter table horsegpt_read.ent_join enable row level security;
alter table horsegpt_read.ent_join_log enable row level security;
alter table horsegpt_read.ent_part enable row level security;
alter table horsegpt_read.ent_placeholder enable row level security;
alter table horsegpt_read.ent_event enable row level security;
alter table horsegpt_read.ent_wpra_class enable row level security;
alter table raw.wpra_events enable row level security;
revoke all on horsegpt_read.ent_word, horsegpt_read.ent_pair_proof, horsegpt_read.ent_join, horsegpt_read.ent_join_log,
  horsegpt_read.ent_part, horsegpt_read.ent_placeholder, horsegpt_read.ent_event, horsegpt_read.ent_wpra_class,
  raw.wpra_events from public, anon, authenticated;

create or replace function horsegpt_read.names_setting(p text) returns numeric language sql stable set search_path to '' as $f$
  select s.value from pipeline.settings s where s.key = p $f$;
-- all patterns of one list as one pattern
create or replace function horsegpt_read.names_words(p text) returns text language sql stable set search_path to '' as $f$
  select coalesce(string_agg('(' || w.word || ')', '|' order by w.word), '^\M$') from horsegpt_read.ent_word w where w.list = p and w.is_on $f$;
create or replace function horsegpt_read.names_suffix(n text) returns text language sql immutable parallel safe as $f$
  select coalesce(substring(' ' || n || ' ' from ' (jr|sr|ii|iii|iv) '), '') $f$;
-- the words between first and last name, without Jr/Sr
create or replace function horsegpt_read.names_middle(n text) returns text language sql immutable parallel safe as $f$
  select nullif(btrim(regexp_replace(btrim(regexp_replace(' ' || n || ' ', ' (jr|sr|ii|iii|iv) ', ' ', 'g')), '^\S+\s*|\s*\S+$', '', 'g')), '') $f$;
-- true when both names carry a middle name and they can't be the same one (A. vs Beth; Ann vs Beth). "a" fits "ann".
create or replace function horsegpt_read.names_middle_clash(a text, b text) returns boolean language sql immutable parallel safe as $f$
  select coalesce(not (x like y || '%' or y like x || '%'), false)
  from (select horsegpt_read.names_middle(a) x, horsegpt_read.names_middle(b) y) t $f$;
-- two people in one name: "Ann & Bo Example", "Ann Example/Bo Sample", "Ann Example, Bo Example" (two words on each side of the comma),
-- "Ann Example Bo Example" (the last name twice; "Ann Example Ann Example" is one person typed twice)
create or replace function horsegpt_read.names_joint(t text) returns boolean language sql immutable parallel safe as $f$
  select coalesce(t ~ '[/&+]' or lower(t) ~ '\s(and|or)\s' or t ~ '^\s*[^, ]+ +[^, ][^,]*,\s*[^, ]+ +[^, ][^,]*$' or t ~ ',.*,.*\w'
    or (lower(t) ~ '^\s*\S+\s+(\S+)\s+\S+\s+\1\s*$' and lower(t) !~ '^\s*(\S+)\s+\S+\s+\1\s'), false) $f$;
-- how a name is shown: "Example, Ann" -> "Ann Example"; "LLC Sample Farms" -> "Sample Farms LLC"; result notes left out. The stored name never changes.
create or replace function horsegpt_read.names_show(t text) returns text language plpgsql stable set search_path to '' as $f$
declare x text := btrim(regexp_replace(t, horsegpt_read.names_words('name_marker'), '', 'gi'));
begin
  if x is null or x = '' or horsegpt_read.names_joint(t) then return t; end if;
  if x ~* '^(llc|inc|ltd|jr|sr)[.,]?\s+\S+\s+\S' then return regexp_replace(x, '^(\w+[.]?),?\s+(.*)$', '\2 \1'); end if;
  if x ~ '^[^,]+,\s*[^,]+$' and x !~* ',\s*(jr\.?|sr\.?|ii|iii|iv|llc|inc\.?|ltd\.?|lp|co\.?)\s*$'
     and x !~ '^\s*\S+\s+\S.*,\s*[A-Z]{2}\s*$' then
    return regexp_replace(x, '^\s*([^,]+?)\s*,\s*([^,]+?)\s*$', '\2 \1'); end if;
  return x;
end $f$;
