-- CrewPay people: where and how each place's crew works, each worker's own facts, papers on file, housing, working student agreements and lesson credit. Additive.
-- Undo: supabase/undo/UNDO_20261227030200_horsegpt_crewpay_people.sql

create table horsegpt.crew_setup (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  work_state text not null check (work_state ~ '^[A-Z]{2}$'),
  work_kind text not null check (work_kind in ('farm', 'other')),
  week_starts smallint not null default 0 check (week_starts between 0 and 6),
  week_changes jsonb not null default '[]' check (jsonb_typeof(week_changes) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index crew_setup_barn on horsegpt.crew_setup (barn_id) where barn_id is not null;
create unique index crew_setup_own on horsegpt.crew_setup (created_by) where barn_id is null;
create index crew_setup_by_idx on horsegpt.crew_setup (created_by);
comment on table horsegpt.crew_setup is 'The state, the kind of work and the first day of the work week for one place, which overtime goes by. week_changes holds each first day of the week and the day it counts from, once pay went by an older one.';

create table horsegpt.crew_terms (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null unique references horsegpt.money_crew (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  work_state text check (work_state ~ '^[A-Z]{2}$'),
  work_kind text check (work_kind in ('farm', 'other')),
  no_overtime boolean not null default false,
  no_overtime_why text check (char_length(no_overtime_why) <= 200),
  under_18 boolean not null default false,
  h2a boolean not null default false,
  student boolean not null default false,
  started_on date,
  ended_on date,
  emergency_name text check (char_length(emergency_name) <= 120),
  emergency_phone text check (char_length(emergency_phone) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_on >= started_on),
  check (not no_overtime or char_length(btrim(coalesce(no_overtime_why, ''))) >= 3)
);
create index crew_terms_by_idx on horsegpt.crew_terms (created_by);
comment on table horsegpt.crew_terms is 'What differs for one worker: another state, no overtime and why, under 18, H-2A, working student. It never holds a tax, visa or bank number.';

create table horsegpt.crew_paper_marks (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references horsegpt.money_crew (id) on delete cascade,
  paper_id uuid not null references horsegpt.crew_paper_kinds (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  done_on date not null,
  runs_out_on date,
  kept_where text check (char_length(kept_where) <= 200),
  created_at timestamptz not null default now(),
  unique (crew_id, paper_id)
);
create index crew_paper_marks_paper_idx on horsegpt.crew_paper_marks (paper_id);
create index crew_paper_marks_by_idx on horsegpt.crew_paper_marks (created_by);
comment on table horsegpt.crew_paper_marks is 'That a worker''s paper is on file, since when and in which folder. Never the paper itself or a number on it.';

create table horsegpt.crew_housing (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  beds smallint not null default 1 check (beds between 1 and 200),
  inspected_on date,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crew_housing_by_idx on horsegpt.crew_housing (created_by);
create index crew_housing_barn_idx on horsegpt.crew_housing (barn_id) where barn_id is not null;
comment on table horsegpt.crew_housing is 'A room, trailer or house the crew can live in.';

create table horsegpt.crew_stays (
  id uuid primary key default gen_random_uuid(),
  housing_id uuid not null references horsegpt.crew_housing (id) on delete cascade,
  crew_id uuid not null references horsegpt.money_crew (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_on date not null,
  to_on date check (to_on >= from_on),
  charge_cents bigint not null default 0 check (charge_cents between 0 and 100000000),
  created_at timestamptz not null default now()
);
create index crew_stays_housing_idx on horsegpt.crew_stays (housing_id, from_on);
create index crew_stays_crew_idx on horsegpt.crew_stays (crew_id, from_on);
create index crew_stays_by_idx on horsegpt.crew_stays (created_by);
comment on table horsegpt.crew_stays is 'Who lives where, from when to when, and what they pay for it a month. Nothing is taken out of pay by itself.';

create table horsegpt.crew_agreements (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references horsegpt.money_crew (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  starts_on date not null,
  ends_on date check (ends_on >= starts_on),
  hours_week numeric(5,2) check (hours_week between 0 and 168),
  lessons_week numeric(4,1) check (lessons_week between 0 and 50),
  lesson_cents bigint check (lesson_cents between 0 and 100000000),
  duties text not null check (char_length(btrim(duties)) between 1 and 2000),
  gets text check (char_length(gets) <= 2000),
  parent_name text check (char_length(parent_name) <= 120),
  status text not null default 'draft' check (status in ('draft', 'sent', 'agreed', 'ended')),
  sent_at timestamptz,
  agreed_on date,
  agreed_name text check (char_length(agreed_name) <= 120),
  agreed_here boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crew_agreements_crew_idx on horsegpt.crew_agreements (crew_id, starts_on desc);
create index crew_agreements_by_idx on horsegpt.crew_agreements (created_by);
create unique index crew_agreements_one_open on horsegpt.crew_agreements (crew_id) where status in ('draft', 'sent');
comment on table horsegpt.crew_agreements is 'What a working student does and gets, and who agreed to it. Its words stay the same once it is sent.';

create table horsegpt.crew_credits (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references horsegpt.money_crew (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  on_day date not null,
  kind text not null check (kind in ('earned', 'used')),
  lessons numeric(5,1) not null check (lessons > 0 and lessons <= 200),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index crew_credits_crew_idx on horsegpt.crew_credits (crew_id, on_day desc);
create index crew_credits_by_idx on horsegpt.crew_credits (created_by);
comment on table horsegpt.crew_credits is 'Lessons a worker earned by working, and the ones they used.';

alter table horsegpt.crew_setup enable row level security;
alter table horsegpt.crew_setup force row level security;
alter table horsegpt.crew_terms enable row level security;
alter table horsegpt.crew_terms force row level security;
alter table horsegpt.crew_paper_marks enable row level security;
alter table horsegpt.crew_paper_marks force row level security;
alter table horsegpt.crew_housing enable row level security;
alter table horsegpt.crew_housing force row level security;
alter table horsegpt.crew_stays enable row level security;
alter table horsegpt.crew_stays force row level security;
alter table horsegpt.crew_agreements enable row level security;
alter table horsegpt.crew_agreements force row level security;
alter table horsegpt.crew_credits enable row level security;
alter table horsegpt.crew_credits force row level security;

create policy crew_setup_read on horsegpt.crew_setup for select to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy crew_setup_add on horsegpt.crew_setup for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.money_can(created_by, barn_id, true));
create policy crew_setup_change on horsegpt.crew_setup for update to authenticated using (horsegpt.money_can(created_by, barn_id, true)) with check (horsegpt.money_can(created_by, barn_id, true));
create policy crew_housing_read on horsegpt.crew_housing for select to authenticated using (horsegpt.money_can(created_by, barn_id, true));
create policy crew_housing_add on horsegpt.crew_housing for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.money_can(created_by, barn_id, true));
create policy crew_housing_change on horsegpt.crew_housing for update to authenticated using (horsegpt.money_can(created_by, barn_id, true)) with check (horsegpt.money_can(created_by, barn_id, true));
create policy crew_housing_drop on horsegpt.crew_housing for delete to authenticated using (horsegpt.money_can(created_by, barn_id, true));

-- A worker's rows follow the crew list: whoever may open the person there may open these.
create policy crew_terms_read on horsegpt.crew_terms for select to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_terms_add on horsegpt.crew_terms for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_terms_change on horsegpt.crew_terms for update to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id)) with check (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_paper_marks_read on horsegpt.crew_paper_marks for select to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_paper_marks_add on horsegpt.crew_paper_marks for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_paper_marks_change on horsegpt.crew_paper_marks for update to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id)) with check (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_paper_marks_drop on horsegpt.crew_paper_marks for delete to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_stays_read on horsegpt.crew_stays for select to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_stays_add on horsegpt.crew_stays for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.money_crew c join horsegpt.crew_housing h on h.id = housing_id where c.id = crew_id and c.barn_id is not distinct from h.barn_id));
create policy crew_stays_change on horsegpt.crew_stays for update to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id)) with check (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_stays_drop on horsegpt.crew_stays for delete to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_agreements_read on horsegpt.crew_agreements for select to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_agreements_add on horsegpt.crew_agreements for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_agreements_change on horsegpt.crew_agreements for update to authenticated using (status = 'draft' and exists (select 1 from horsegpt.money_crew c where c.id = crew_id)) with check (status = 'draft');
create policy crew_agreements_drop on horsegpt.crew_agreements for delete to authenticated using (status = 'draft' and exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_credits_read on horsegpt.crew_credits for select to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_credits_add on horsegpt.crew_credits for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.money_crew c where c.id = crew_id));
create policy crew_credits_drop on horsegpt.crew_credits for delete to authenticated using (exists (select 1 from horsegpt.money_crew c where c.id = crew_id));

revoke all on horsegpt.crew_setup, horsegpt.crew_terms, horsegpt.crew_paper_marks, horsegpt.crew_housing, horsegpt.crew_stays, horsegpt.crew_agreements, horsegpt.crew_credits from public, anon, authenticated;
grant select on horsegpt.crew_setup, horsegpt.crew_terms, horsegpt.crew_paper_marks, horsegpt.crew_housing, horsegpt.crew_stays, horsegpt.crew_agreements, horsegpt.crew_credits to authenticated;
grant delete on horsegpt.crew_paper_marks, horsegpt.crew_housing, horsegpt.crew_stays, horsegpt.crew_agreements, horsegpt.crew_credits to authenticated;
grant insert (created_by, barn_id, work_state, work_kind, week_starts), update (work_state, work_kind, week_starts) on horsegpt.crew_setup to authenticated;
grant insert (created_by, crew_id, work_state, work_kind, no_overtime, no_overtime_why, under_18, h2a, student, started_on, ended_on, emergency_name, emergency_phone), update (work_state, work_kind, no_overtime, no_overtime_why, under_18, h2a, student, started_on, ended_on, emergency_name, emergency_phone) on horsegpt.crew_terms to authenticated;
grant insert (created_by, crew_id, paper_id, done_on, runs_out_on, kept_where), update (done_on, runs_out_on, kept_where) on horsegpt.crew_paper_marks to authenticated;
grant insert (created_by, barn_id, name, beds, inspected_on, notes), update (name, beds, inspected_on, notes) on horsegpt.crew_housing to authenticated;
grant insert (created_by, housing_id, crew_id, from_on, to_on, charge_cents), update (from_on, to_on, charge_cents) on horsegpt.crew_stays to authenticated;
grant insert (created_by, crew_id, starts_on, ends_on, hours_week, lessons_week, lesson_cents, duties, gets, parent_name), update (starts_on, ends_on, hours_week, lessons_week, lesson_cents, duties, gets, parent_name) on horsegpt.crew_agreements to authenticated;
grant insert (created_by, crew_id, on_day, kind, lessons, note) on horsegpt.crew_credits to authenticated;
grant select, insert, update, delete on horsegpt.crew_setup, horsegpt.crew_terms, horsegpt.crew_paper_marks, horsegpt.crew_housing, horsegpt.crew_stays, horsegpt.crew_agreements, horsegpt.crew_credits to service_role;
create trigger crew_setup_touch before update on horsegpt.crew_setup for each row execute function horsegpt.touch_updated_at();
create trigger crew_terms_touch before update on horsegpt.crew_terms for each row execute function horsegpt.touch_updated_at();
create trigger crew_housing_touch before update on horsegpt.crew_housing for each row execute function horsegpt.touch_updated_at();
create trigger crew_agreements_touch before update on horsegpt.crew_agreements for each row execute function horsegpt.touch_updated_at();
create trigger crew_paper_marks_guard before insert on horsegpt.crew_paper_marks for each row execute function horsegpt.crew_row_guard();
create trigger crew_housing_guard before insert on horsegpt.crew_housing for each row execute function horsegpt.crew_row_guard();
create trigger crew_stays_guard before insert on horsegpt.crew_stays for each row execute function horsegpt.crew_row_guard();
create trigger crew_agreements_guard before insert on horsegpt.crew_agreements for each row execute function horsegpt.crew_row_guard();
create trigger crew_credits_guard before insert on horsegpt.crew_credits for each row execute function horsegpt.crew_row_guard();

-- Under 18 by their own account, or because the ones who run the crew said so.
create function horsegpt.crew_young(p_crew uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.money_crew c left join horsegpt.crew_terms t on t.crew_id = c.id where c.id = p_crew and (coalesce(t.under_18, false) or (c.user_id is not null and horsegpt.is_minor_account(c.user_id))));
$$;
-- The workers of one place who are under 18, for the ones who handle its pay.
create function horsegpt.crew_young_list(p_barn uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select c.id from horsegpt.money_crew c
   where c.barn_id is not distinct from p_barn and (p_barn is not null or c.created_by = (select auth.uid())) and horsegpt.money_can(c.created_by, c.barn_id, true) and horsegpt.crew_young(c.id);
$$;

-- Everything an agreement says in typed words, as one text.
create function horsegpt.crew_agreement_words(g horsegpt.crew_agreements)
returns text language sql immutable set search_path = '' as $$
  select g.duties || coalesce(chr(10) || 'Gets: ' || g.gets, '') || coalesce(chr(10) || 'Parent: ' || g.parent_name, '');
$$;
-- Whether the worker may read an agreement: it isn't a draft, its words may show to them, and it was sent or they have no block with the one who wrote it.
create function horsegpt.crew_agreement_shown(g horsegpt.crew_agreements, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select g.status <> 'draft' and horsegpt.crew_words_ok(p_user, g.created_by)
    and (g.sent_at is not null or not exists (select 1 from horsegpt.blocks b where (b.blocker = p_user and b.blocked = g.created_by) or (b.blocker = g.created_by and b.blocked = p_user)));
$$;

-- The ones who run the crew send an agreement, write down that it was signed on paper, or end it.
create function horsegpt.crew_agreement_mark(p_id uuid, p_to text, p_name text default null, p_on date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare g horsegpt.crew_agreements%rowtype; c horsegpt.money_crew%rowtype; v_name text := nullif(left(btrim(p_name), 120), ''); v_may text;
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  select * into g from horsegpt.crew_agreements where id = p_id for update;
  select * into c from horsegpt.money_crew where id = g.crew_id;
  if c.id is null or not horsegpt.money_can(c.created_by, c.barn_id, true) then raise exception 'HG_NOT_FOUND: that agreement is gone' using errcode = '22023'; end if;
  if p_to = 'sent' and g.status = 'draft' then
    if c.user_id is null then raise exception 'HG_NO_ACCOUNT: they have no account here. Print it and have it signed on paper' using errcode = '22023'; end if;
    v_may := horsegpt.crew_may_send(c.user_id, horsegpt.money_keeper(c.created_by, c.barn_id));
    if v_may = 'blocked' then raise exception 'HG_BLOCKED: you can''t send it to them here. Print it and have it signed on paper' using errcode = '22023'; end if;
    if v_may <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501'; end if;
    update horsegpt.crew_agreements set status = 'sent', sent_at = now() where id = g.id;
    perform horsegpt.crew_tell(c.user_id, c.barn_id, 'agreement', g.id, horsegpt.crew_agreement_words(g));
    perform horsegpt.notify(c.user_id, 'comments', 'crew_agreement', 'Read your working student agreement', 'What you do and what you get for it', '/crew/mine', (select auth.uid()), 'crew_agreement', g.id);
  elsif p_to = 'draft' and g.status = 'sent' then
    update horsegpt.crew_agreements set status = 'draft', sent_at = null where id = g.id;
  elsif p_to = 'agreed' and g.status in ('draft', 'sent') then
    if v_name is null or p_on is null or p_on > current_date + 1 then raise exception 'HG_WHO: type who signed it and the day they signed' using errcode = '22023'; end if;
    if horsegpt.crew_young(c.id) and nullif(btrim(g.parent_name), '') is null then raise exception 'HG_PARENT_NAME: they are under 18. Type the parent''s name in the agreement first' using errcode = '22023'; end if;
    update horsegpt.crew_agreements set status = 'agreed', agreed_on = p_on, agreed_name = v_name, agreed_here = false where id = g.id;
  elsif p_to = 'ended' and g.status = 'agreed' then
    update horsegpt.crew_agreements set status = 'ended', ends_on = greatest(least(coalesce(ends_on, current_date), current_date), starts_on) where id = g.id;
  else raise exception 'HG_STALE: that agreement already changed. Reload the page' using errcode = '22023'; end if;
end $$;

-- The worker agrees by typing their name. Somebody under 18 can read it here, and a parent signs on paper.
create function horsegpt.crew_agreement_yes(p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); g horsegpt.crew_agreements%rowtype; c horsegpt.money_crew%rowtype; v_name text := nullif(left(btrim(p_name), 120), '');
begin
  select * into g from horsegpt.crew_agreements where id = p_id for update;
  select * into c from horsegpt.money_crew where id = g.crew_id;
  if c.id is null or v_me is null or c.user_id is distinct from v_me or not horsegpt.is_member() or g.status = 'draft' then raise exception 'HG_NOT_FOUND: that agreement is gone' using errcode = '22023'; end if;
  if g.status <> 'sent' then raise exception 'HG_STALE: that agreement already changed. Reload the page' using errcode = '22023'; end if;
  if horsegpt.crew_young(c.id) then raise exception 'HG_PARENT_SIGNS: a parent signs this one on paper, because you are under 18' using errcode = '42501'; end if;
  if v_name is null then raise exception 'HG_WHO: type your name' using errcode = '22023'; end if;
  update horsegpt.crew_agreements set status = 'agreed', agreed_on = current_date, agreed_name = v_name, agreed_here = true where id = g.id;
  perform horsegpt.notify(horsegpt.money_keeper(g.created_by, c.barn_id), 'comments', 'crew_agreement_yes', c.name || ' agreed to the working student agreement', null, '/crew/people/' || c.id, v_me, 'crew_agreement', g.id);
end $$;
revoke all on function horsegpt.crew_agreement_words(horsegpt.crew_agreements), horsegpt.crew_agreement_shown(horsegpt.crew_agreements, uuid), horsegpt.crew_young(uuid), horsegpt.crew_young_list(uuid), horsegpt.crew_agreement_mark(uuid, text, text, date), horsegpt.crew_agreement_yes(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.crew_young_list(uuid), horsegpt.crew_agreement_mark(uuid, text, text, date), horsegpt.crew_agreement_yes(uuid, text) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('crew_setup', 'id', '{id}', 'financial_ledger_entry', 'crew_setup', null, null, 'created_by', 'belongs_to', true, true, 'How one place pays its crew, made a node when first looked up'),
  ('crew_terms', 'id', '{id}', 'financial_ledger_entry', 'crew_term', null, null, 'created_by', 'belongs_to', true, true, 'What differs for one worker, made a node when first looked up'),
  ('crew_paper_marks', 'id', '{id}', 'contract_legal_waiver', 'crew_paper_mark', null, null, 'created_by', 'belongs_to', true, true, 'A worker''s paper on file, made a node when first looked up'),
  ('crew_housing', 'id', '{id}', 'place_venue', 'crew_housing', null, null, 'created_by', 'belongs_to', true, true, 'Housing for the crew, made a node when first looked up'),
  ('crew_stays', 'id', '{id}', 'place_venue', 'crew_stay', null, null, 'created_by', 'belongs_to', true, true, 'Who lives in crew housing, made a node when first looked up'),
  ('crew_agreements', 'id', '{id}', 'contract_legal_waiver', 'crew_agreement', null, null, 'created_by', 'belongs_to', true, true, 'A working student agreement, made a node when first looked up'),
  ('crew_credits', 'id', '{id}', 'financial_ledger_entry', 'crew_credit', null, null, 'created_by', 'belongs_to', true, true, 'Lessons earned or used, made a node when first looked up');
create trigger crew_setup_node after delete on horsegpt.crew_setup for each row execute function core.sync_node_trigger();
create trigger crew_terms_node after delete on horsegpt.crew_terms for each row execute function core.sync_node_trigger();
create trigger crew_paper_marks_node after delete on horsegpt.crew_paper_marks for each row execute function core.sync_node_trigger();
create trigger crew_housing_node after delete on horsegpt.crew_housing for each row execute function core.sync_node_trigger();
create trigger crew_stays_node after delete on horsegpt.crew_stays for each row execute function core.sync_node_trigger();
create trigger crew_agreements_node after delete on horsegpt.crew_agreements for each row execute function core.sync_node_trigger();
create trigger crew_credits_node after delete on horsegpt.crew_credits for each row execute function core.sync_node_trigger();
