-- SafeHaven: a rescue office with intake, foster homes, a stage for each horse and an adoption agreement; retirement board; and a private request for help matched to programs.

create table horsegpt.safehaven_fosters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  farm_id uuid references horsegpt.profiles(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 160),
  city text check (char_length(city) <= 80),
  state text check (state ~ '^[A-Z]{2}$'),
  spaces integer check (spaces between 0 and 1000),
  notes text check (char_length(notes) <= 1500),
  status text not null default 'open' check (status in ('open', 'full', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index safehaven_fosters_owner_idx on horsegpt.safehaven_fosters (owner_id);

create index safehaven_fosters_farm_id_idx on horsegpt.safehaven_fosters (farm_id);

alter table horsegpt.safehaven_fosters enable row level security;
alter table horsegpt.safehaven_fosters force row level security;

create policy safehaven_fosters_see on horsegpt.safehaven_fosters for select to authenticated using (horsegpt.land_can(owner_id, farm_id, 'team'));

create policy safehaven_fosters_add on horsegpt.safehaven_fosters for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.land_can(owner_id, farm_id, 'manage'));

create policy safehaven_fosters_change on horsegpt.safehaven_fosters for update to authenticated using (horsegpt.land_can(owner_id, farm_id, 'manage')) with check (horsegpt.land_can(owner_id, farm_id, 'manage'));

create policy safehaven_fosters_remove on horsegpt.safehaven_fosters for delete to authenticated using (horsegpt.land_can(owner_id, farm_id, 'manage'));

revoke all on horsegpt.safehaven_fosters from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.safehaven_fosters to authenticated;
grant all on horsegpt.safehaven_fosters to service_role;

create trigger safehaven_fosters_guard before insert or update on horsegpt.safehaven_fosters for each row execute function horsegpt.land_row_guard('safehaven_rows_per_day');

create trigger safehaven_fosters_node after delete on horsegpt.safehaven_fosters for each row execute function core.sync_node_trigger();

alter table horsegpt.safehaven_cases add column farm_id uuid references horsegpt.profiles(id) on delete set null;

create index safehaven_cases_farm_id_idx on horsegpt.safehaven_cases (farm_id);

alter table horsegpt.safehaven_cases add column horse_name text check (char_length(horse_name) <= 120);

alter table horsegpt.safehaven_cases add column came_how text check (came_how in ('owner_surrender', 'seizure', 'auction', 'stray', 'transfer', 'born_here', 'other'));

alter table horsegpt.safehaven_cases add column came_from text check (char_length(came_from) <= 300);

alter table horsegpt.safehaven_cases add column intake_on date;

alter table horsegpt.safehaven_cases add column stage text not null default 'intake' check (stage in ('intake', 'vet_check', 'rehab', 'training', 'ready', 'pending', 'adopted', 'sanctuary', 'passed'));

alter table horsegpt.safehaven_cases add column condition text check (char_length(condition) <= 2000);

alter table horsegpt.safehaven_cases add column foster_id uuid references horsegpt.safehaven_fosters(id) on delete set null;

create index safehaven_cases_foster_id_idx on horsegpt.safehaven_cases (foster_id);

alter table horsegpt.safehaven_cases add column listing_id uuid references horsegpt.rehoming_listings(id) on delete set null;

create index safehaven_cases_listing_id_idx on horsegpt.safehaven_cases (listing_id);

alter table horsegpt.safehaven_cases add column fee_cents bigint check (fee_cents between 0 and 100000000000);

alter table horsegpt.safehaven_cases add column adopted_on date;

alter table horsegpt.safehaven_cases add column next_check_on date;

alter table horsegpt.safehaven_cases add column check_done_at timestamptz;

alter table horsegpt.safehaven_cases add column tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60);

alter table horsegpt.safehaven_cases add column updated_at timestamptz not null default now();

create trigger safehaven_cases_guard before insert or update on horsegpt.safehaven_cases for each row execute function horsegpt.land_row_guard('safehaven_rows_per_day');

create policy safehaven_cases_farm_see on horsegpt.safehaven_cases for select to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'team'));

create policy safehaven_cases_farm_change on horsegpt.safehaven_cases for update to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit')) with check (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit'));

create function horsegpt.safe_case_can(p_case uuid, p_need text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.safehaven_cases c where c.id = p_case and horsegpt.land_can(c.owner_id, c.farm_id, p_need));
$$;
revoke all on function horsegpt.safe_case_can(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.safe_case_can(uuid, text) to authenticated, service_role;

create table horsegpt.safehaven_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  case_id uuid not null references horsegpt.safehaven_cases(id) on delete cascade,
  on_date date not null default current_date,
  kind text not null default 'other' check (kind in ('vet', 'farrier', 'dental', 'feed', 'training', 'check_in', 'other')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  cost_cents bigint check (cost_cents between 0 and 100000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index safehaven_notes_owner_idx on horsegpt.safehaven_notes (owner_id);

create index safehaven_notes_case_id_idx on horsegpt.safehaven_notes (case_id);

alter table horsegpt.safehaven_notes enable row level security;
alter table horsegpt.safehaven_notes force row level security;

create policy safehaven_notes_see on horsegpt.safehaven_notes for select to authenticated using (horsegpt.safe_case_can(case_id, 'team'));

create policy safehaven_notes_add on horsegpt.safehaven_notes for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.safe_case_can(case_id, 'edit'));

create policy safehaven_notes_change on horsegpt.safehaven_notes for update to authenticated using (horsegpt.safe_case_can(case_id, 'edit')) with check (horsegpt.safe_case_can(case_id, 'edit'));

create policy safehaven_notes_remove on horsegpt.safehaven_notes for delete to authenticated using (horsegpt.safe_case_can(case_id, 'edit'));

revoke all on horsegpt.safehaven_notes from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.safehaven_notes to authenticated;
grant all on horsegpt.safehaven_notes to service_role;

create trigger safehaven_notes_guard before insert or update on horsegpt.safehaven_notes for each row execute function horsegpt.land_row_guard('safehaven_rows_per_day');

create trigger safehaven_notes_node after delete on horsegpt.safehaven_notes for each row execute function core.sync_node_trigger();

-- An agreement outlives the horse's file: both sides keep what was agreed even when the rescue deletes the file.

create table horsegpt.safehaven_agreements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  case_id uuid references horsegpt.safehaven_cases(id) on delete set null,
  adopter_id uuid references auth.users(id) on delete set null,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  fee_cents bigint check (fee_cents between 0 and 100000000000),
  terms text not null check (char_length(btrim(terms)) between 1 and 8000),
  answered_at timestamptz,
  answer text check (answer in ('yes', 'no')),
  typed_name text check (char_length(typed_name) <= 120),
  taken_back_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index safehaven_agreements_owner_idx on horsegpt.safehaven_agreements (owner_id);

create index safehaven_agreements_case_id_idx on horsegpt.safehaven_agreements (case_id);

create index safehaven_agreements_adopter_id_idx on horsegpt.safehaven_agreements (adopter_id);

alter table horsegpt.safehaven_agreements enable row level security;
alter table horsegpt.safehaven_agreements force row level security;

create policy safehaven_agreements_see on horsegpt.safehaven_agreements for select to authenticated using (horsegpt.safe_case_can(case_id, 'manage') or adopter_id = (select auth.uid()) or (horsegpt.is_member() and owner_id = (select auth.uid())));

revoke all on horsegpt.safehaven_agreements from public, anon, authenticated;
grant select on horsegpt.safehaven_agreements to authenticated;
grant all on horsegpt.safehaven_agreements to service_role;

create trigger safehaven_agreements_guard before insert or update on horsegpt.safehaven_agreements for each row execute function horsegpt.land_row_guard('');

create trigger safehaven_agreements_node after delete on horsegpt.safehaven_agreements for each row execute function core.sync_node_trigger();

create function horsegpt.safe_agreement_send(p_case uuid, p_handle text, p_fee bigint, p_terms text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_who uuid := horsegpt.land_member_by_handle(p_handle); v_name text; v_id uuid;
begin
  if not horsegpt.safe_case_can(p_case, 'manage') then raise exception 'HG_NOT_FOUND: case' using errcode = '22023'; end if;
  if v_who is null or v_who = v_me then raise exception 'HG_NO_MEMBER: nobody by that name' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_who) then raise exception 'HG_ADULT: an adult has to adopt' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_terms, ''))) < 20 then raise exception 'HG_BAD_VALUE: terms' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.safehaven_cases c where c.id = p_case and c.stage in ('adopted', 'passed')) then raise exception 'HG_PLACED: this horse is not looking for a home' using errcode = '22023'; end if;
  update horsegpt.safehaven_agreements set taken_back_at = now() where case_id = p_case and answer is null and taken_back_at is null;
  select coalesce(c.horse_name, c.title) into v_name from horsegpt.safehaven_cases c where c.id = p_case;
  insert into horsegpt.safehaven_agreements (owner_id, case_id, adopter_id, horse_name, fee_cents, terms) values (v_me, p_case, v_who, left(v_name, 120), p_fee, btrim(p_terms)) returning id into v_id;
  update horsegpt.safehaven_cases set stage = 'pending' where id = p_case;
  perform horsegpt.notify(v_who, 'horses', 'adoption_agreement', 'Adoption agreement for ' || v_name, 'Read it, then say yes or no.', '/rescue/office/agreements/' || v_id, v_me, 'safehaven_agreements', v_id);
  return v_id;
end;
$$;
revoke all on function horsegpt.safe_agreement_send(uuid, text, bigint, text) from public, anon, authenticated;
grant execute on function horsegpt.safe_agreement_send(uuid, text, bigint, text) to authenticated, service_role;

create function horsegpt.safe_agreement_answer(p_agreement uuid, p_yes boolean, p_name text) returns void language plpgsql volatile security definer set search_path = '' as $$
declare g horsegpt.safehaven_agreements; v_me uuid := (select auth.uid());
begin
  select * into g from horsegpt.safehaven_agreements where id = p_agreement and adopter_id = v_me and case_id is not null and answer is null and taken_back_at is null for update;
  if not found then raise exception 'HG_NOT_FOUND: agreement' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULT: an adult has to adopt' using errcode = '42501'; end if;
  if p_yes and char_length(btrim(coalesce(p_name, ''))) < 3 then raise exception 'HG_BAD_VALUE: name' using errcode = '22023'; end if;
  update horsegpt.safehaven_agreements set answered_at = now(), answer = case when p_yes then 'yes' else 'no' end, typed_name = case when p_yes then btrim(p_name) end where id = g.id;
  update horsegpt.safehaven_cases c set stage = case when p_yes then 'adopted' else 'ready' end, status = case when p_yes then 'placed' else 'open' end, adopted_on = case when p_yes then current_date end,
    fee_cents = coalesce(g.fee_cents, c.fee_cents), next_check_on = case when p_yes then current_date + horsegpt.setting_int('safehaven_check_days') else c.next_check_on end, check_done_at = null where c.id = g.case_id;
  update horsegpt.rehoming_listings l set status = case when p_yes then 'adopted' else 'available' end, adopted_at = case when p_yes then now() end
    from horsegpt.safehaven_cases c where c.id = g.case_id and l.id = c.listing_id and (l.owner_id = c.owner_id or l.owner_id = g.owner_id);
  perform horsegpt.notify(g.owner_id, 'horses', 'adoption_answer', horsegpt.display_name(v_me) || case when p_yes then ' said yes to adopting ' else ' said no to adopting ' end || g.horse_name, null, '/rescue/office/' || g.case_id, v_me, 'safehaven_agreements', g.id);
end;
$$;
revoke all on function horsegpt.safe_agreement_answer(uuid, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.safe_agreement_answer(uuid, boolean, text) to authenticated, service_role;

-- An agreement waits only while its horse is pending. Move the horse to any other stage and the agreement is taken back, so a late yes can't undo what happened since.

create function horsegpt.safe_stage_moved() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.safehaven_agreements set taken_back_at = now() where case_id = new.id and answer is null and taken_back_at is null;
  return null;
end;
$$;
revoke all on function horsegpt.safe_stage_moved() from public, anon, authenticated;

create trigger safehaven_cases_stage after update of stage on horsegpt.safehaven_cases for each row
  when (new.stage is distinct from old.stage and new.stage <> 'pending') execute function horsegpt.safe_stage_moved();

create function horsegpt.safe_agreement_back(p_agreement uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_case uuid;
begin
  update horsegpt.safehaven_agreements set taken_back_at = now() where id = p_agreement and answer is null and taken_back_at is null and horsegpt.safe_case_can(case_id, 'manage') returning case_id into v_case;
  if v_case is null then raise exception 'HG_NOT_FOUND: agreement' using errcode = '22023'; end if;
  update horsegpt.safehaven_cases set stage = 'ready' where id = v_case and stage = 'pending';
end;
$$;
revoke all on function horsegpt.safe_agreement_back(uuid) from public, anon, authenticated;
grant execute on function horsegpt.safe_agreement_back(uuid) to authenticated, service_role;

create table horsegpt.safehaven_retirees (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  farm_id uuid references horsegpt.profiles(id) on delete set null,
  animal_id uuid references horsegpt.animals(id) on delete set null,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  place_name text check (char_length(place_name) <= 160),
  place_contact text check (char_length(place_contact) <= 300),
  month_cents bigint check (month_cents between 0 and 100000000000),
  next_board_on date,
  board_day integer check (board_day between 1 and 31),
  started_on date,
  last_visit_on date,
  notes text check (char_length(notes) <= 2000),
  status text not null default 'living' check (status in ('living', 'moved', 'passed')),
  closed_at timestamptz,
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index safehaven_retirees_owner_idx on horsegpt.safehaven_retirees (owner_id);

create index safehaven_retirees_farm_id_idx on horsegpt.safehaven_retirees (farm_id);

create index safehaven_retirees_animal_id_idx on horsegpt.safehaven_retirees (animal_id);

alter table horsegpt.safehaven_retirees enable row level security;
alter table horsegpt.safehaven_retirees force row level security;

create policy safehaven_retirees_see on horsegpt.safehaven_retirees for select to authenticated using (horsegpt.land_can(owner_id, farm_id, 'team'));

create policy safehaven_retirees_add on horsegpt.safehaven_retirees for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy safehaven_retirees_change on horsegpt.safehaven_retirees for update to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit')) with check (horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy safehaven_retirees_remove on horsegpt.safehaven_retirees for delete to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit'));

revoke all on horsegpt.safehaven_retirees from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.safehaven_retirees to authenticated;
grant all on horsegpt.safehaven_retirees to service_role;

create trigger safehaven_retirees_guard before insert or update on horsegpt.safehaven_retirees for each row execute function horsegpt.land_row_guard('safehaven_rows_per_day');

create trigger safehaven_retirees_node after delete on horsegpt.safehaven_retirees for each row execute function core.sync_node_trigger();

create trigger safehaven_cases_due after insert or update or delete on horsegpt.safehaven_cases for each row execute function horsegpt.land_due_sync('horse_name', 'next_check_on', 'check_done_at', 'horses', 'private', 'Adoption check-in:');

create trigger safehaven_retirees_due after insert or update or delete on horsegpt.safehaven_retirees for each row execute function horsegpt.land_due_sync('horse_name', 'next_board_on', 'closed_at', 'money', 'private', 'Retirement board due:');

-- Board due on the 31st comes round on the last day of a short month, then on the 31st again.

create function horsegpt.safe_next_board(p_on date, p_day integer) returns date language sql immutable set search_path = '' as $$
  select (date_trunc('month', p_on) + interval '1 month')::date
    + least(coalesce(p_day, extract(day from p_on)::integer), extract(day from date_trunc('month', p_on) + interval '2 months' - interval '1 day')::integer) - 1;
$$;
revoke all on function horsegpt.safe_next_board(date, integer) from public, anon, authenticated;
grant execute on function horsegpt.safe_next_board(date, integer) to authenticated, service_role;

create function horsegpt.safe_board_paid(p_retiree uuid) returns date language plpgsql volatile security invoker set search_path = '' as $$
declare v_next date;
begin
  update horsegpt.safehaven_retirees set next_board_on = horsegpt.safe_next_board(next_board_on, board_day) where id = p_retiree and next_board_on is not null returning next_board_on into v_next;
  if v_next is null then raise exception 'HG_NOT_FOUND: board' using errcode = '22023'; end if;
  return v_next;
end;
$$;
revoke all on function horsegpt.safe_board_paid(uuid) from public, anon, authenticated;
grant execute on function horsegpt.safe_board_paid(uuid) to authenticated, service_role;

-- Anyone can make a calendar item that names any row, so ticking one off changes the row only when the member ticking it may change that row by the app's own rule.

create function horsegpt.safe_calendar_done() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if new.source_table = 'safehaven_cases' then update horsegpt.safehaven_cases set check_done_at = now() where id = new.source_id and horsegpt.land_can(owner_id, farm_id, 'edit');
  else update horsegpt.safehaven_retirees set next_board_on = horsegpt.safe_next_board(next_board_on, board_day) where id = new.source_id and horsegpt.land_can(owner_id, farm_id, 'edit'); end if;
  return null;
end;
$$;
revoke all on function horsegpt.safe_calendar_done() from public, anon, authenticated;

create trigger safe_calendar_done after update of status on horsegpt.calendar_events for each row
  when (new.status = 'done' and old.status = 'open' and new.source_table in ('safehaven_cases', 'safehaven_retirees')) execute function horsegpt.safe_calendar_done();

create table horsegpt.safehaven_help (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  needs text[] not null check (cardinality(needs) between 1 and 12 and needs <@ array['hay', 'vet', 'farrier', 'dental', 'gelding', 'board', 'transport', 'rehome', 'euthanasia', 'disaster', 'other']),
  state text not null check (state ~ '^[A-Z]{2}$'),
  horses integer check (horses between 0 and 10000),
  story text check (char_length(story) <= 3000),
  status text not null default 'open' check (status in ('open', 'helped', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index safehaven_help_owner_idx on horsegpt.safehaven_help (owner_id);

alter table horsegpt.safehaven_help enable row level security;
alter table horsegpt.safehaven_help force row level security;

create policy safehaven_help_see on horsegpt.safehaven_help for select to authenticated using (owner_id = (select auth.uid()));

create policy safehaven_help_add on horsegpt.safehaven_help for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.is_member());

create policy safehaven_help_change on horsegpt.safehaven_help for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy safehaven_help_remove on horsegpt.safehaven_help for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on horsegpt.safehaven_help from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.safehaven_help to authenticated;
grant all on horsegpt.safehaven_help to service_role;

create trigger safehaven_help_guard before insert or update on horsegpt.safehaven_help for each row execute function horsegpt.land_row_guard('safehaven_rows_per_day');

create trigger safehaven_help_node after delete on horsegpt.safehaven_help for each row execute function core.sync_node_trigger();

create table horsegpt.safehaven_programs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 160),
  needs text[] not null check (cardinality(needs) > 0 and needs <@ array['hay', 'vet', 'farrier', 'dental', 'gelding', 'board', 'transport', 'rehome', 'euthanasia', 'disaster', 'other']),
  states text[] not null default '{}',
  what_it_does text not null check (char_length(what_it_does) between 2 and 500),
  how_to_ask text check (char_length(how_to_ask) <= 500),
  url text check (url ~ '^https?://[^ ]+$' and char_length(url) <= 500),
  source_url text not null check (source_url ~ '^https?://[^ ]+$' and char_length(source_url) <= 500),
  checked_on date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table horsegpt.safehaven_programs enable row level security;
alter table horsegpt.safehaven_programs force row level security;
create policy safehaven_programs_see on horsegpt.safehaven_programs for select to authenticated using (active and horsegpt.is_member() or horsegpt.is_admin());
revoke all on horsegpt.safehaven_programs from public, anon, authenticated;
grant select on horsegpt.safehaven_programs to authenticated;
grant all on horsegpt.safehaven_programs to service_role;
create trigger safehaven_programs_node after delete on horsegpt.safehaven_programs for each row execute function core.sync_node_trigger();

create function horsegpt.safe_program_save(p_id uuid, p_name text, p_needs text[], p_states text[], p_what text, p_how text, p_url text, p_source text, p_active boolean, p_reason text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_old jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can edit programs' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_BAD_VALUE: reason' using errcode = '22023'; end if;
  if p_id is null then
    insert into horsegpt.safehaven_programs (name, needs, states, what_it_does, how_to_ask, url, source_url, checked_on, active)
    values (btrim(p_name), p_needs, coalesce(p_states, '{}'), btrim(p_what), nullif(btrim(p_how), ''), nullif(btrim(p_url), ''), btrim(p_source), current_date, p_active) returning id into v_id;
  else
    select to_jsonb(g) into v_old from horsegpt.safehaven_programs g where g.id = p_id;
    update horsegpt.safehaven_programs set name = btrim(p_name), needs = p_needs, states = coalesce(p_states, '{}'), what_it_does = btrim(p_what), how_to_ask = nullif(btrim(p_how), ''), url = nullif(btrim(p_url), ''),
      source_url = btrim(p_source), checked_on = current_date, active = p_active, updated_at = now() where id = p_id returning id into v_id;
    if v_id is null then raise exception 'HG_NOT_FOUND: program' using errcode = '22023'; end if;
  end if;
  perform horsegpt.audit_write('safehaven.program', 'safehaven_program', v_id::text, v_old, (select to_jsonb(g) from horsegpt.safehaven_programs g where g.id = v_id), btrim(p_reason));
  return v_id;
end;
$$;
revoke all on function horsegpt.safe_program_save(uuid, text, text[], text[], text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.safe_program_save(uuid, text, text[], text[], text, text, text, text, boolean, text) to authenticated, service_role;

-- Programs that help owners directly, from the pages named in source_url. The page tells members to call first, because details change.
insert into horsegpt.safehaven_programs (name, needs, states, what_it_does, how_to_ask, url, source_url, checked_on) values
  ('Vet Direct Safety Net', '{vet,euthanasia}', '{}', 'Up to $500 toward emergency care such as wounds, choke, eye trouble or colic treated on the farm, or humane euthanasia.', 'Ask your vet if they are signed up. The vet applies, not the owner.', 'https://aaep.org/guidelines-resources/horse-owner-resources/vet-direct-safety-net/', 'https://aaep.org/guidelines-resources/horse-owner-resources/vet-direct-safety-net/', '2026-12-26'),
  ('Alaska Equine Rescue', '{hay,vet,farrier}', '{AK}', 'Hay, grain, vet and farrier help.', null, 'http://www.alaskaequinerescue.com/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Arizona Coalition for Equines', '{hay,euthanasia}', '{AZ}', 'Feed, hay and end of life costs.', null, 'https://www.facebook.com/ArizonaCoalitionforEquines/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Equine Voices Rescue and Sanctuary', '{vet,euthanasia}', '{AZ}', 'Humane euthanasia help and a medical care fund.', null, 'https://equinevoices.org/support-euthanasia-fund/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Equine Assistance Project', '{hay,board,farrier,vet,rehome}', '{CA}', 'Short-term hay, board, farrier and vet help, and rehoming.', null, 'https://equineassist.org/our-programs/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Sonoma Action For Equine Rescue', '{rehome}', '{CA}', 'Rehoming for horses that lost their place.', null, 'https://www.facebook.com/SAFERHORSE/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Colorado Horse Rescue', '{hay,farrier,dental,vet}', '{CO}', 'Part of the cost of hay, feed, farrier, dental, shots or minor vet care, up to $250.', null, 'https://www.chr.org/equine-crisis/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Front Range Equine Rescue', '{euthanasia,disaster,gelding}', '{CO}', 'Humane euthanasia, moving horses out in a disaster, and gelding help.', null, 'https://www.frontrangeequinerescue.org/programs/horse-owner-assistance-programs/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('South Eastern Equine Rescue', '{rehome,other}', '{GA}', 'Education, help and rescue.', null, 'https://www.facebook.com/SouthEasternEquineRescue/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Maine State Society for the Protection of Animals', '{hay,vet,farrier}', '{ME}', 'Short-term feed, vet or farrier help.', null, 'https://www.facebook.com/MEHorseRescue/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('New England Equine Rescue North', '{hay,rehome}', '{MA}', 'Short-term feed help and free ads for rehoming.', null, 'http://www.neernorth.org/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Michigan Horse Welfare', '{hay,board}', '{MI}', 'Hay help and short-term boarding.', null, 'http://www.michiganhorsewelfare.org/hay-bank', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Montana Horse Sanctuary', '{vet,gelding,hay,euthanasia}', '{MT}', 'Help with emergency vet work, gelding, feed and euthanasia. Asks for part of it back.', null, 'http://www.montanahorsesanctuary.org/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Becky''s Gift Equine Relief', '{hay,farrier,vet}', '{NH}', 'Feed, hay, farrier and basic vet care.', null, 'http://www.beckysgift.org/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Equine Protection Fund', '{hay,gelding}', '{NM}', 'Emergency feed and gelding help.', null, 'http://equineprotectionfund.org/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Oregon Hay Bank', '{hay,vet,gelding,dental}', '{OR}', 'Feed, vet care, gelding and dental help.', null, 'http://oregonhaybank.org/?page_id=39', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Sound Equine Options', '{vet,hay,euthanasia}', '{OR}', 'Emergency vet care, hay and no-cost euthanasia.', null, 'http://www.soundequineoptions.org/programs', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26'),
  ('Habitat for Horses', '{hay}', '{TX}', 'Emergency hay and feed.', null, 'https://www.habitatforhorses.org/', 'https://redrover.org/2024/01/11/resources-for-horses/', '2026-12-26');

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('safehaven_rows_per_day', '300', false, false, 'Counts horses, foster homes, notes, retired horses and help requests together.', 'integer', 1, 10000, null, false, 'Rescue records a member can add in a day', 'SafeHaven', 'rows'),
  ('safehaven_check_days', '30', false, false, 'Sets the first check-in date when an adopter says yes.', 'integer', 1, 365, null, false, 'Days after an adoption to check in', 'SafeHaven', 'days'),
  ('safehaven_soon_days', '30', false, false, 'Used on the rescue office page for check-ins and board.', 'integer', 1, 365, null, false, 'Days ahead shown as coming up', 'SafeHaven', 'days'),
  ('safehaven_terms', '"The adopter will give this horse proper food, water, shelter, farrier and vet care.\nThe adopter will not sell, give away or send this horse to auction or slaughter.\nIf the adopter can no longer keep this horse, it comes back to the rescue.\nThe rescue may visit or ask for photos to check on this horse."', false, false, 'The rescue edits it before sending. Not legal advice; the attorney still has to read it.', 'text', null, null, 8000, false, 'Adoption agreement text filled in to start', 'SafeHaven', null)
  on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
  select key, 'safehaven', category, value_kind, jsonb_strip_nulls(jsonb_build_object('min', min_value, 'max', max_value, 'max_length', max_length)), unit, label, description, 'low'
  from horsegpt.system_settings where key in ('safehaven_rows_per_day', 'safehaven_check_days', 'safehaven_soon_days', 'safehaven_terms');

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('safehaven_fosters', 'id', '{id}', 'team_role', 'foster_home', null, 'name', 'owner_id', 'belongs_to', true, true, 'A foster home a rescue uses, with its contact details'),
  ('safehaven_notes', 'id', '{id}', 'document_artifact', 'rescue_note', null, null, 'owner_id', 'belongs_to', true, true, 'A note and cost on a rescue horse'),
  ('safehaven_agreements', 'id', '{id}', 'contract_legal_waiver', 'adoption_agreement', null, 'horse_name', 'owner_id', 'belongs_to', true, true, 'An adoption agreement a rescue sent and the answer it got'),
  ('safehaven_retirees', 'id', '{id}', 'document_artifact', 'retired_horse', null, 'horse_name', 'owner_id', 'belongs_to', true, true, 'A retired horse, where it lives and when board is due'),
  ('safehaven_help', 'id', '{id}', 'document_artifact', 'help_request', null, null, 'owner_id', 'belongs_to', true, true, 'A private request for help with horses. Only the person who wrote it can read it'),
  ('safehaven_programs', 'id', '{id}', 'organization', 'help_program', null, 'name', null, 'belongs_to', true, true, 'A program that helps horse owners, with its source and the day it was checked')
  on conflict (home_table) do nothing;
