-- Admin Studio rulebook screens (E-D-07 / S-D-07-07) plus the HorseGPT copy of
-- associations, programs, event tags, horse incentive links, typed rule lines,
-- weekly page checks and settings. Add-only. Undo: undo/UNDO_20261220160000_horsegpt_rulebook_studio.sql
-- S-D-07-09 is out of scope: ident.things.kind is not changed.

create table horsegpt.rulebook_orgs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('association', 'producer', 'series', 'club', 'venue', 'company', 'unknown')),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  abbrev text,
  website text,
  status text not null default 'suggested' check (status in ('confirmed', 'suggested', 'rejected')),
  origin text not null default 'seed',
  created_at timestamptz not null default now(),
  updated_by text not null default 'seed',
  updated_at timestamptz not null default now()
);

create table horsegpt.rulebook_programs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  kind text not null,
  website text,
  run_by uuid references horsegpt.rulebook_orgs (id),
  status text not null default 'confirmed' check (status in ('confirmed', 'suggested', 'rejected')),
  origin text not null default 'seed',
  created_at timestamptz not null default now()
);

create table horsegpt.rulebook_links (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null,
  subject_kind text not null check (subject_kind in ('event', 'horse', 'program', 'org')),
  subject_name text not null,
  rel text not null check (rel in ('run_by', 'sanctioned_by', 'organized_by', 'produced_by',
    'nominated_to', 'enrolled_in', 'paid_in')),
  object_id uuid not null,
  object_name text not null,
  score numeric not null check (score >= 0 and score <= 1),
  method text not null,
  season text not null default '',
  status text not null default 'suggested' check (status in ('auto', 'confirmed', 'suggested', 'rejected')),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (subject_id, rel, object_id, season)
);

create table horsegpt.rulebook_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references horsegpt.rulebook_orgs (id),
  program_id uuid references horsegpt.rulebook_programs (id),
  rule_kind text not null,
  season_year int,
  season_label text,
  title text not null,
  amount numeric,
  amount_text text,
  currency text,
  due_text text,
  due_date date,
  detail text,
  source_url text,
  version int not null default 1,
  valid_to timestamptz,
  created_at timestamptz not null default now()
);

create table horsegpt.rulebook_changes (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  thing_id uuid,
  url text,
  detail text not null,
  seen_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz
);

create table horsegpt.rulebook_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value text not null,
  note text not null,
  updated_by text not null default 'seed',
  updated_at timestamptz not null default now()
);

create table horsegpt.rulebook_watch_pages (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  thing_id uuid,
  why text not null,
  last_hash text,
  last_status int,
  last_checked timestamptz,
  last_changed timestamptz,
  next_check timestamptz not null default now(),
  active boolean not null default true
);

insert into horsegpt.rulebook_settings (key, value, note) values
  ('auto_link_min', '0.95', 'Links at or above this score count as confirmed; below it they show as suggested.'),
  ('watch.every_days', '7', 'Days between checks of each association, program and rule page.'),
  ('watch.pages_per_run', '150', 'Most pages the watcher reads in one run.');

insert into horsegpt.rulebook_orgs (id, kind, name, abbrev, website, status, origin) values
  ('11111111-1111-4111-8111-000000000001', 'association', 'Women''s Professional Rodeo Association', 'WPRA', 'https://wpra.com', 'confirmed', 'seed'),
  ('11111111-1111-4111-8111-000000000002', 'association', 'Professional Rodeo Cowboys Association', 'PRCA', 'https://www.prorodeo.com', 'confirmed', 'seed'),
  ('11111111-1111-4111-8111-000000000003', 'association', 'Barrel Futurities of America', 'BFA', null, 'confirmed', 'seed'),
  ('11111111-1111-4111-8111-000000000004', 'association', 'Better Barrel Races', 'BBR', 'https://betterbarrelraces.com', 'confirmed', 'seed'),
  ('11111111-1111-4111-8111-000000000005', 'association', 'United States Team Roping Championships', 'USTRC', 'https://www.ustrc.com', 'confirmed', 'seed'),
  ('11111111-1111-4111-8111-000000000006', 'association', 'World Series of Team Roping', 'WSTR', 'https://wstr.com', 'confirmed', 'seed'),
  ('11111111-1111-4111-8111-000000000007', 'association', 'National Barrel Horse Association', 'NBHA', 'https://nbha.com', 'confirmed', 'seed'),
  ('11111111-1111-4111-8111-000000000008', 'producer', 'Cedar Draw Productions', null, null, 'suggested', 'event mention'),
  ('11111111-1111-4111-8111-000000000009', 'producer', 'Sample Rodeo Company', null, null, 'confirmed', 'seed');

insert into horsegpt.rulebook_programs (id, slug, name, kind, website, run_by, origin) values
  ('22222222-2222-4222-8222-000000000001', 'wpra_pro_elite', 'WPRA Pro Elite Sire Incentive', 'incentive', 'https://wpra.com', '11111111-1111-4111-8111-000000000001', 'seed'),
  ('22222222-2222-4222-8222-000000000002', 'bfa_world', 'BFA World Championship Futurity', 'futurity', null, '11111111-1111-4111-8111-000000000003', 'seed'),
  ('22222222-2222-4222-8222-000000000003', 'bbr_world_finals', 'BBR World Finals', 'series', 'https://betterbarrelraces.com', '11111111-1111-4111-8111-000000000004', 'seed');

insert into horsegpt.rulebook_links (subject_id, subject_kind, subject_name, rel, object_id, object_name, score, method, status) values
  ('22222222-2222-4222-8222-000000000001', 'program', 'WPRA Pro Elite Sire Incentive', 'run_by', '11111111-1111-4111-8111-000000000001', 'WPRA', 1.0, 'program name holds abbreviation', 'confirmed'),
  ('22222222-2222-4222-8222-000000000002', 'program', 'BFA World Championship Futurity', 'run_by', '11111111-1111-4111-8111-000000000003', 'BFA', 1.0, 'program name holds abbreviation', 'confirmed'),
  ('22222222-2222-4222-8222-000000000003', 'program', 'BBR World Finals', 'run_by', '11111111-1111-4111-8111-000000000004', 'BBR', 1.0, 'program name holds abbreviation', 'confirmed'),
  ('33333333-3333-4333-8333-000000000001', 'event', 'Cedar Draw Spring Barrel Bash', 'sanctioned_by', '11111111-1111-4111-8111-000000000007', 'NBHA', 0.98, 'named on event', 'confirmed'),
  ('33333333-3333-4333-8333-000000000001', 'event', 'Cedar Draw Spring Barrel Bash', 'produced_by', '11111111-1111-4111-8111-000000000008', 'Cedar Draw Productions', 0.80, 'named on event', 'suggested'),
  ('33333333-3333-4333-8333-000000000001', 'event', 'Cedar Draw Spring Barrel Bash', 'organized_by', '11111111-1111-4111-8111-000000000009', 'Sample Rodeo Company', 0.90, 'named on event', 'suggested'),
  ('44444444-4444-4444-8444-000000000001', 'horse', 'Sample Dusty Echo', 'nominated_to', '22222222-2222-4222-8222-000000000002', 'BFA World Championship Futurity', 0.85, 'barrel horse name key', 'suggested'),
  ('44444444-4444-4444-8444-000000000002', 'horse', 'Sample Brisk Arrow', 'enrolled_in', '22222222-2222-4222-8222-000000000001', 'WPRA Pro Elite Sire Incentive', 0.85, 'stallion enrollment name', 'suggested'),
  ('44444444-4444-4444-8444-000000000003', 'horse', 'Sample Noble Grove', 'paid_in', '22222222-2222-4222-8222-000000000003', 'BBR World Finals', 0.85, 'barrel horse name key', 'suggested');

insert into horsegpt.rulebook_rules (org_id, program_id, rule_kind, season_year, season_label, title, amount, amount_text, currency, due_text, due_date, detail, source_url, version) values
  ('11111111-1111-4111-8111-000000000001', '22222222-2222-4222-8222-000000000001', 'nomination', 2026, '2026', 'WPRA Pro Elite nomination fee', 250, '$250', 'USD', 'January 15, 2026', '2026-01-15', 'Stallion nomination for the WPRA Pro Elite Sire Incentive.', 'https://wpra.com/?p=4396', 1),
  ('11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000002', 'enrollment', 2026, '2026', 'BFA futurity enrollment', 500, '$500', 'USD', 'March 1, 2026', '2026-03-01', 'Foal enrollment for the BFA World Championship Futurity.', null, 1),
  ('11111111-1111-4111-8111-000000000002', null, 'season', 2026, '2026', 'PRCA season rules', null, null, 'USD', null, null, 'How PRCA standings count rodeos in the 2026 season.', 'https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf', 1),
  ('11111111-1111-4111-8111-000000000007', null, 'sanction', 2026, '2026', 'NBHA show sanctioning', null, null, 'USD', null, null, 'NBHA rulebook section B: Show sanctioning.', 'https://nbha.com/official-rulebook/', 1),
  ('11111111-1111-4111-8111-000000000001', null, 'circuit', 2027, '2027', 'WPRA circuits', null, null, 'USD', null, null, 'WPRA bylaws cover membership, circuits, violations and penalties.', 'https://wpra.com/?p=4396', 1),
  ('11111111-1111-4111-8111-000000000004', '22222222-2222-4222-8222-000000000003', 'payout', 2026, '2026', 'BBR World Finals added money', null, null, 'USD', null, null, 'Rules and conditions for the 2026 BBR World Finals.', 'https://betterbarrelraces.com/sites/default/files/2026-02/2026%20BBRWF%20Rules%20%26%20Conditions.pdf', 1),
  ('11111111-1111-4111-8111-000000000005', null, 'circuit', 2026, '2026', 'USTRC circuit qualification', null, null, 'USD', null, null, 'USTRC team roping circuit and finals qualification.', 'https://www.ustrc.com', 1),
  ('11111111-1111-4111-8111-000000000006', null, 'circuit', 2026, '2026', 'WSTR series qualification', null, null, 'USD', null, null, 'World Series of Team Roping series and classification rules.', 'https://wstr.com', 1);

insert into horsegpt.rulebook_changes (kind, thing_id, url, detail) values
  ('rule page changed', '11111111-1111-4111-8111-000000000001', 'https://wpra.com/?p=4396', 'WPRA rule book page text changed since the last weekly check.');

insert into horsegpt.rulebook_watch_pages (url, thing_id, why) values
  ('https://wpra.com/?p=4396', '11111111-1111-4111-8111-000000000001', 'association rulebook'),
  ('https://prorodeo.org/Documents/Portal/Home/PrcaBusiness/2026-PRCA-Rule-Book.pdf', '11111111-1111-4111-8111-000000000002', 'association rulebook'),
  ('https://nbha.com/official-rulebook/', '11111111-1111-4111-8111-000000000007', 'association rulebook'),
  ('https://betterbarrelraces.com/sites/default/files/2026-02/2026%20BBRWF%20Rules%20%26%20Conditions.pdf', '11111111-1111-4111-8111-000000000004', 'association rulebook');

alter table horsegpt.rulebook_orgs enable row level security;
alter table horsegpt.rulebook_programs enable row level security;
alter table horsegpt.rulebook_links enable row level security;
alter table horsegpt.rulebook_rules enable row level security;
alter table horsegpt.rulebook_changes enable row level security;
alter table horsegpt.rulebook_settings enable row level security;
alter table horsegpt.rulebook_watch_pages enable row level security;
alter table horsegpt.rulebook_orgs force row level security;
alter table horsegpt.rulebook_programs force row level security;
alter table horsegpt.rulebook_links force row level security;
alter table horsegpt.rulebook_rules force row level security;
alter table horsegpt.rulebook_changes force row level security;
alter table horsegpt.rulebook_settings force row level security;
alter table horsegpt.rulebook_watch_pages force row level security;

create policy rulebook_orgs_admin_read on horsegpt.rulebook_orgs for select to authenticated using (horsegpt.is_admin());
create policy rulebook_programs_admin_read on horsegpt.rulebook_programs for select to authenticated using (horsegpt.is_admin());
create policy rulebook_links_admin_read on horsegpt.rulebook_links for select to authenticated using (horsegpt.is_admin());
create policy rulebook_rules_admin_read on horsegpt.rulebook_rules for select to authenticated using (horsegpt.is_admin());
create policy rulebook_changes_admin_read on horsegpt.rulebook_changes for select to authenticated using (horsegpt.is_admin());
create policy rulebook_settings_admin_read on horsegpt.rulebook_settings for select to authenticated using (horsegpt.is_admin());
create policy rulebook_watch_admin_read on horsegpt.rulebook_watch_pages for select to authenticated using (horsegpt.is_admin());

grant select on horsegpt.rulebook_orgs, horsegpt.rulebook_programs, horsegpt.rulebook_links, horsegpt.rulebook_rules,
  horsegpt.rulebook_changes, horsegpt.rulebook_settings, horsegpt.rulebook_watch_pages to authenticated;

create or replace function horsegpt.rulebook_decide_org(p_id uuid, p_status text, p_kind text, p_reason text)
returns horsegpt.rulebook_orgs language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.rulebook_orgs;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can review a rulebook org' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if p_status not in ('confirmed', 'suggested', 'rejected') then
    raise exception 'HG_BAD_VALUE: status' using errcode = '22023';
  end if;
  update horsegpt.rulebook_orgs
     set status = p_status, kind = coalesce(nullif(btrim(p_kind), ''), kind), updated_by = 'admin', updated_at = now()
   where id = p_id
   returning * into v_row;
  if not found then raise exception 'HG_NOT_FOUND: org' using errcode = '22023'; end if;
  perform horsegpt.audit_write('rulebook.org', 'rulebook_org', v_row.id::text, null,
    jsonb_build_object('status', v_row.status, 'kind', v_row.kind), btrim(p_reason));
  return v_row;
end $$;

create or replace function horsegpt.rulebook_decide_link(p_id uuid, p_status text, p_reason text)
returns horsegpt.rulebook_links language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.rulebook_links;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can review a rulebook link' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if p_status not in ('confirmed', 'rejected') then
    raise exception 'HG_BAD_VALUE: status' using errcode = '22023';
  end if;
  update horsegpt.rulebook_links
     set status = p_status, decided_by = 'admin', decided_at = now()
   where id = p_id
   returning * into v_row;
  if not found then raise exception 'HG_NOT_FOUND: link' using errcode = '22023'; end if;
  perform horsegpt.audit_write('rulebook.link', 'rulebook_link', v_row.id::text, null,
    jsonb_build_object('status', v_row.status, 'rel', v_row.rel), btrim(p_reason));
  return v_row;
end $$;

create or replace function horsegpt.rulebook_mark_change_reviewed(p_id uuid, p_reason text)
returns horsegpt.rulebook_changes language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.rulebook_changes;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can review a rule change' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  update horsegpt.rulebook_changes
     set reviewed_by = 'admin', reviewed_at = now()
   where id = p_id and reviewed_at is null
   returning * into v_row;
  if not found then raise exception 'HG_NOT_FOUND: change' using errcode = '22023'; end if;
  perform horsegpt.audit_write('rulebook.change', 'rulebook_change', v_row.id::text, null,
    jsonb_build_object('kind', v_row.kind), btrim(p_reason));
  return v_row;
end $$;

create or replace function horsegpt.rulebook_set_setting(p_key text, p_value text, p_reason text)
returns horsegpt.rulebook_settings language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.rulebook_settings;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can edit a rulebook setting' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  update horsegpt.rulebook_settings
     set value = p_value, updated_by = 'admin', updated_at = now()
   where key = p_key
   returning * into v_row;
  if not found then raise exception 'HG_NOT_FOUND: setting' using errcode = '22023'; end if;
  perform horsegpt.audit_write('rulebook.setting', 'rulebook_setting', v_row.key, null,
    jsonb_build_object('value', v_row.value), btrim(p_reason));
  return v_row;
end $$;

create or replace function horsegpt.rulebook_record_page_check(p_url text, p_status int, p_hash text, p_excerpt text)
returns horsegpt.rulebook_watch_pages language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.rulebook_watch_pages; v_days int;
begin
  select coalesce(nullif(value, '')::int, 7) into v_days from horsegpt.rulebook_settings where key = 'watch.every_days';
  select * into v_row from horsegpt.rulebook_watch_pages where url = p_url;
  if not found then raise exception 'HG_NOT_FOUND: watch page' using errcode = '22023'; end if;
  if p_status in (404, 410) then
    insert into horsegpt.rulebook_changes (kind, thing_id, url, detail)
    values ('rule page gone', v_row.thing_id, p_url, 'HTTP ' || p_status);
  elsif p_hash is not null and v_row.last_hash is not null and p_hash <> v_row.last_hash then
    insert into horsegpt.rulebook_changes (kind, thing_id, url, detail)
    values ('rule page changed', v_row.thing_id, p_url, coalesce(left(p_excerpt, 500), 'page changed'));
  end if;
  update horsegpt.rulebook_watch_pages
     set last_status = p_status, last_checked = now(), last_hash = coalesce(p_hash, last_hash),
         last_changed = case when p_hash is distinct from last_hash and last_hash is not null and p_hash is not null
                             then now() else last_changed end,
         next_check = now() + make_interval(days => v_days)
   where url = p_url
   returning * into v_row;
  return v_row;
end $$;

revoke all on function horsegpt.rulebook_decide_org(uuid, text, text, text) from public, anon;
revoke all on function horsegpt.rulebook_decide_link(uuid, text, text) from public, anon;
revoke all on function horsegpt.rulebook_mark_change_reviewed(uuid, text) from public, anon;
revoke all on function horsegpt.rulebook_set_setting(text, text, text) from public, anon;
revoke all on function horsegpt.rulebook_record_page_check(text, int, text, text) from public, anon, authenticated;
grant execute on function horsegpt.rulebook_decide_org(uuid, text, text, text) to authenticated;
grant execute on function horsegpt.rulebook_decide_link(uuid, text, text) to authenticated;
grant execute on function horsegpt.rulebook_mark_change_reviewed(uuid, text) to authenticated;
grant execute on function horsegpt.rulebook_set_setting(text, text, text) to authenticated;
grant execute on function horsegpt.rulebook_record_page_check(text, int, text, text) to service_role;
