-- FarmFund, the papers: applications with their checklist, and the loss log with its photos. Dates go on the calendar, so Today shows them.
-- Undo: supabase/undo/UNDO_20261227040200_horsegpt_farmfund_applications.sql
create table if not exists horsegpt.fund_applications (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  program_id uuid references horsegpt.fund_programs (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  status text not null default 'gathering' check (status in ('gathering', 'sent', 'approved', 'denied', 'stopped')),
  due_on date,
  sent_on date,
  asked_cents bigint check (asked_cents between 0 and 100000000000),
  given_cents bigint check (given_cents between 0 and 100000000000),
  applicant text check (char_length(applicant) <= 160),
  statement text check (char_length(statement) <= 6000),
  notes text check (char_length(notes) <= 2000),
  parts text[] not null default '{}' check (parts <@ array['owns', 'year', 'stock', 'land', 'losses', 'loans', 'results']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fund_applications_by_idx on horsegpt.fund_applications (created_by, status);
create index if not exists fund_applications_barn_idx on horsegpt.fund_applications (barn_id) where barn_id is not null;
create index if not exists fund_applications_program_idx on horsegpt.fund_applications (program_id) where program_id is not null;
comment on table horsegpt.fund_applications is 'An application a member is putting together: where it stands, its date and what goes in the packet. Private to the people who keep those books.';

create table if not exists horsegpt.fund_application_items (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references horsegpt.fund_applications (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  part text check (part in ('owns', 'year', 'stock', 'land', 'losses', 'loans', 'results')),
  done boolean not null default false,
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists fund_application_items_app_idx on horsegpt.fund_application_items (application_id, position);
create index if not exists fund_application_items_by_idx on horsegpt.fund_application_items (created_by);
comment on table horsegpt.fund_application_items is 'The papers one application needs, ticked off one by one.';

create table if not exists horsegpt.fund_losses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  program_id uuid references horsegpt.fund_programs (id) on delete set null,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{1,29}$'),
  cause text not null check (cause ~ '^[a-z][a-z0-9_]{1,29}$'),
  happened_on date not null,
  until_on date,
  what text not null check (char_length(btrim(what)) between 1 and 1000),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  how_many integer check (how_many between 0 and 1000000),
  weight_lb integer check (weight_lb between 0 and 100000),
  worth_cents bigint check (worth_cents between 0 and 100000000000),
  place text check (char_length(place) <= 200),
  witness text check (char_length(witness) <= 200),
  told_on date,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (until_on is null or until_on >= happened_on)
);
create index if not exists fund_losses_by_idx on horsegpt.fund_losses (created_by, happened_on desc);
create index if not exists fund_losses_barn_idx on horsegpt.fund_losses (barn_id) where barn_id is not null;
create index if not exists fund_losses_program_idx on horsegpt.fund_losses (program_id) where program_id is not null;
create index if not exists fund_losses_animal_idx on horsegpt.fund_losses (animal_id) where animal_id is not null;
comment on table horsegpt.fund_losses is 'What a disaster took, with dates and a value the member typed, for a program that asks for proof.';

create table if not exists horsegpt.fund_loss_photos (
  id uuid primary key default gen_random_uuid(),
  loss_id uuid not null references horsegpt.fund_losses (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_path text not null unique check (char_length(file_path) <= 300) constraint fund_loss_photos_plain_path check (horsegpt.plain_path(file_path)),
  file_name text not null check (char_length(file_name) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists fund_loss_photos_loss_idx on horsegpt.fund_loss_photos (loss_id, created_at);
create index if not exists fund_loss_photos_by_idx on horsegpt.fund_loss_photos (created_by);
comment on table horsegpt.fund_loss_photos is 'Photos and papers that prove a loss. The files sit in private storage.';

alter table horsegpt.fund_applications enable row level security;
alter table horsegpt.fund_applications force row level security;
alter table horsegpt.fund_application_items enable row level security;
alter table horsegpt.fund_application_items force row level security;
alter table horsegpt.fund_losses enable row level security;
alter table horsegpt.fund_losses force row level security;
alter table horsegpt.fund_loss_photos enable row level security;
alter table horsegpt.fund_loss_photos force row level security;
-- The third word is true on purpose: a person who may only look at the books does not see applications or losses.
create policy fund_applications_read on horsegpt.fund_applications for select to authenticated using ((select auth.uid()) is not null and horsegpt.money_can(created_by, barn_id, true));
create policy fund_application_items_read on horsegpt.fund_application_items for select to authenticated using ((select auth.uid()) is not null and exists (select 1 from horsegpt.fund_applications a where a.id = application_id and horsegpt.money_can(a.created_by, a.barn_id, true)));
create policy fund_losses_read on horsegpt.fund_losses for select to authenticated using ((select auth.uid()) is not null and horsegpt.money_can(created_by, barn_id, true));
create policy fund_loss_photos_read on horsegpt.fund_loss_photos for select to authenticated using ((select auth.uid()) is not null and exists (select 1 from horsegpt.fund_losses l where l.id = loss_id and horsegpt.money_can(l.created_by, l.barn_id, true)));
revoke all on horsegpt.fund_applications, horsegpt.fund_application_items, horsegpt.fund_losses, horsegpt.fund_loss_photos from public, anon, authenticated;
grant select on horsegpt.fund_applications, horsegpt.fund_application_items, horsegpt.fund_losses, horsegpt.fund_loss_photos to authenticated;
grant select, insert, update, delete on horsegpt.fund_applications, horsegpt.fund_application_items, horsegpt.fund_losses, horsegpt.fund_loss_photos to service_role;
create trigger fund_applications_touch before update on horsegpt.fund_applications for each row execute function horsegpt.touch_updated_at();
create trigger fund_losses_touch before update on horsegpt.fund_losses for each row execute function horsegpt.touch_updated_at();

-- Puts one FarmFund date on the calendar with a reminder, or takes it off when the day is null or past. Private for a member's own; for the barn's money people when it is a barn's.
create or replace function horsegpt.fund_calendar(p_table text, p_id uuid, p_by uuid, p_barn uuid, p_kind text, p_title text, p_due date, p_days integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ev uuid; v_who uuid := horsegpt.money_keeper(p_by, p_barn);
begin
  delete from horsegpt.calendar_events where source_table = p_table and source_id = p_id and status = 'open';
  if p_due is null or p_due < current_date then return; end if;
  insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, visibility, source_table, source_id)
  values (v_who, p_barn, 'money', p_kind, left(p_title, 200), p_due::timestamp at time zone 'UTC', true, case when p_barn is null then 'private' else 'shared' end, p_table, p_id) returning id into v_ev;
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, v_who, p_days * 1440) on conflict do nothing;
end $$;

-- The next date of a program: its own day, or the yearly one that comes next.
create or replace function horsegpt.fund_next_due(p_program uuid)
returns date language sql stable security definer set search_path = '' as $$
  select case when f.after_loss then null
              when f.due_on >= current_date then f.due_on
              when f.due_month is null then null
              else (select min(d) from (select (make_date(y, f.due_month, 1) + (least(f.due_day, extract(day from make_date(y, f.due_month, 1) + interval '1 month - 1 day')::int) - 1)) d
                      from generate_series(extract(year from current_date)::int, extract(year from current_date)::int + 1) y) x where d >= current_date) end
    from horsegpt.fund_programs f where f.id = p_program;
$$;
-- The last day to tell a disaster program about a loss: its month and day in the year after the loss.
create or replace function horsegpt.fund_loss_due(p_program uuid, p_happened date)
returns date language sql stable security definer set search_path = '' as $$
  select make_date(extract(year from p_happened)::int + 1, f.due_month, 1) + (least(f.due_day, extract(day from make_date(extract(year from p_happened)::int + 1, f.due_month, 1) + interval '1 month - 1 day')::int) - 1)
    from horsegpt.fund_programs f where f.id = p_program and f.after_loss;
$$;

create or replace function horsegpt.fund_application_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; v_id uuid := p_id; v_program uuid := nullif(p ->> 'program_id', '')::uuid; o horsegpt.fund_applications%rowtype; f horsegpt.fund_programs%rowtype;
begin
  if not horsegpt.flag_on('app_farmfund') then raise exception 'HG_OFF: FarmFund is switched off' using errcode = '22023'; end if;
  if v_id is null then
    if v_me is null or not horsegpt.money_can(v_me, v_barn, true) then raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501'; end if;
    if (select count(*) from horsegpt.fund_applications a where a.created_by = v_me) >= horsegpt.setting_int('farmfund_applications_max') then raise exception 'HG_TOO_MANY: remove an old application first' using errcode = '22023'; end if;
    if v_program is not null then
      select * into f from horsegpt.fund_programs x where x.id = v_program and x.active;
      if not found then raise exception 'HG_NOT_FOUND: that program is gone' using errcode = '22023'; end if;
    end if;
    insert into horsegpt.fund_applications (created_by, barn_id, program_id, name, due_on, parts)
    values (v_me, v_barn, v_program, coalesce(f.name, btrim(p ->> 'name')), coalesce(nullif(p ->> 'due_on', '')::date, horsegpt.fund_next_due(v_program)),
            array(select distinct x ->> 'part' from jsonb_array_elements(coalesce(f.papers, '[]'::jsonb)) x where x ->> 'part' in ('owns', 'year', 'stock', 'land', 'losses', 'loans', 'results')))
    returning * into o;
    v_id := o.id;
    insert into horsegpt.fund_application_items (application_id, created_by, label, part, position)
    select v_id, v_me, x ->> 'label', case when x ->> 'part' in ('owns', 'year', 'stock', 'land', 'losses', 'loans', 'results') then x ->> 'part' end, n
      from jsonb_array_elements(coalesce(f.papers, '[]'::jsonb)) with ordinality u (x, n);
  else
    select * into o from horsegpt.fund_applications where id = v_id for update;
    if not found or not horsegpt.money_can(o.created_by, o.barn_id, true) then raise exception 'HG_NOT_FOUND: that application is gone' using errcode = '22023'; end if;
    update horsegpt.fund_applications set name = btrim(p ->> 'name'), status = coalesce(p ->> 'status', 'gathering'), due_on = nullif(p ->> 'due_on', '')::date,
      sent_on = case when coalesce(p ->> 'status', 'gathering') in ('gathering', 'stopped') then sent_on else coalesce(nullif(p ->> 'sent_on', '')::date, sent_on, current_date) end,
      asked_cents = (p ->> 'asked_cents')::bigint, given_cents = (p ->> 'given_cents')::bigint, notes = nullif(btrim(p ->> 'notes'), '') where id = v_id returning * into o;
  end if;
  perform horsegpt.fund_calendar('fund_applications', o.id, o.created_by, o.barn_id, 'fund_due', 'Last day: ' || o.name, case when o.status = 'gathering' then o.due_on end, horsegpt.setting_int('farmfund_remind_days'));
  return v_id;
end $$;

-- What the packet says and shows. The records themselves are read fresh each time it is opened.
create or replace function horsegpt.fund_packet_set(p_id uuid, p_applicant text, p_statement text, p_parts text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.fund_applications a set applicant = nullif(btrim(p_applicant), ''), statement = nullif(btrim(p_statement), ''), parts = coalesce(p_parts, '{}') where a.id = p_id and horsegpt.money_can(a.created_by, a.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that application is gone' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.fund_paper_add(p_application uuid, p_label text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform 1 from horsegpt.fund_applications a where a.id = p_application and horsegpt.money_can(a.created_by, a.barn_id, true) for update;
  if not found then raise exception 'HG_NOT_FOUND: that application is gone' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.fund_application_items i where i.application_id = p_application) >= horsegpt.setting_int('farmfund_papers_max') then raise exception 'HG_TOO_MANY: this list has all the papers it can hold' using errcode = '22023'; end if;
  insert into horsegpt.fund_application_items (application_id, created_by, label, position)
  select p_application, (select auth.uid()), btrim(p_label), coalesce(max(i.position), 0) + 1 from horsegpt.fund_application_items i where i.application_id = p_application returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.fund_paper_tick(p_id uuid, p_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.fund_application_items i set done = p_done from horsegpt.fund_applications a where i.id = p_id and a.id = i.application_id and horsegpt.money_can(a.created_by, a.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that paper is gone' using errcode = '22023'; end if;
end $$;
create or replace function horsegpt.fund_paper_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.fund_application_items i using horsegpt.fund_applications a where i.id = p_id and a.id = i.application_id and horsegpt.money_can(a.created_by, a.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that paper is gone' using errcode = '22023'; end if;
end $$;
create or replace function horsegpt.fund_application_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.fund_applications a where a.id = p_id and horsegpt.money_can(a.created_by, a.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that application is gone' using errcode = '22023'; end if;
  delete from horsegpt.calendar_events where source_table = 'fund_applications' and source_id = p_id and status = 'open';
end $$;

-- A horse that belongs in these books: the member's own, or the barn owner's own that the barn keeps. A client's horse, or one a person can only look at, never goes on a loss.
create or replace function horsegpt.fund_horse_ok(p_animal uuid, p_by uuid, p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_animal is null or exists (select 1 from horsegpt.animals a where a.id = p_animal and a.hidden_at is null
     and case when p_barn is null then a.owner_id = p_by
              else a.owner_id = (select p.owner_id from horsegpt.profiles p where p.id = p_barn) and exists (select 1 from horsegpt.barn_horses h where h.barn_id = p_barn and h.animal_id = a.id) end);
$$;

create or replace function horsegpt.fund_loss_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id; v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; v_horse uuid := nullif(p ->> 'animal_id', '')::uuid; v_program uuid := nullif(p ->> 'program_id', '')::uuid; o horsegpt.fund_losses%rowtype; f record;
begin
  if not horsegpt.flag_on('app_farmfund') then raise exception 'HG_OFF: FarmFund is switched off' using errcode = '22023'; end if;
  if v_id is not null then
    select * into o from horsegpt.fund_losses where id = v_id for update;
    if not found or not horsegpt.money_can(o.created_by, o.barn_id, true) then raise exception 'HG_NOT_FOUND: that loss is gone' using errcode = '22023'; end if;
    v_barn := o.barn_id;
  elsif v_me is null or not horsegpt.money_can(v_me, v_barn, true) then raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501';
  elsif (select count(*) from horsegpt.fund_losses l where l.created_by = v_me) >= horsegpt.setting_int('farmfund_losses_max') then raise exception 'HG_TOO_MANY: remove an old loss first' using errcode = '22023'; end if;
  if horsegpt.fund_word('farmfund_loss_kinds', p ->> 'kind') is null and (p ->> 'kind') is distinct from o.kind then raise exception 'HG_BAD_KIND: pick what was lost from the list' using errcode = '22023'; end if;
  if horsegpt.fund_word('farmfund_loss_causes', p ->> 'cause') is null and (p ->> 'cause') is distinct from o.cause then raise exception 'HG_BAD_CAUSE: pick the cause from the list' using errcode = '22023'; end if;
  if (p ->> 'happened_on')::date > current_date + 1 then raise exception 'HG_BAD_DATES: that day has not come yet' using errcode = '22023'; end if;
  if (p ->> 'happened_on')::date < date '1990-01-01' then raise exception 'HG_BAD_DATES: check the year' using errcode = '22023'; end if;
  if v_horse is distinct from o.animal_id and not horsegpt.fund_horse_ok(v_horse, coalesce(o.created_by, v_me), v_barn) then raise exception 'HG_NOT_FOUND: that horse is not yours to pick' using errcode = '42501'; end if;
  if v_program is not null and v_program is distinct from o.program_id and not exists (select 1 from horsegpt.fund_programs x where x.id = v_program and x.active and x.after_loss) then raise exception 'HG_NOT_FOUND: that program is gone' using errcode = '22023'; end if;
  if v_id is null then
    insert into horsegpt.fund_losses (created_by, barn_id, kind, cause, happened_on, what) values (v_me, v_barn, p ->> 'kind', p ->> 'cause', (p ->> 'happened_on')::date, btrim(p ->> 'what')) returning id into v_id;
  end if;
  update horsegpt.fund_losses set program_id = v_program, kind = p ->> 'kind', cause = p ->> 'cause', happened_on = (p ->> 'happened_on')::date, until_on = nullif(p ->> 'until_on', '')::date, what = btrim(p ->> 'what'), animal_id = v_horse,
    how_many = (p ->> 'how_many')::integer, weight_lb = (p ->> 'weight_lb')::integer, worth_cents = (p ->> 'worth_cents')::bigint, place = nullif(btrim(p ->> 'place'), ''), witness = nullif(btrim(p ->> 'witness'), ''),
    told_on = nullif(p ->> 'told_on', '')::date, notes = nullif(btrim(p ->> 'notes'), '') where id = v_id returning * into o;
  select x.name into f from horsegpt.fund_programs x where x.id = o.program_id;
  perform horsegpt.fund_calendar('fund_losses', o.id, o.created_by, o.barn_id, 'fund_loss_due', 'Last day to report a loss: ' || coalesce(f.name, ''), case when o.told_on is null then horsegpt.fund_loss_due(o.program_id, o.happened_on) end, horsegpt.setting_int('farmfund_remind_days'));
  return v_id;
end $$;

create or replace function horsegpt.fund_loss_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.fund_losses l where l.id = p_id and horsegpt.money_can(l.created_by, l.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that loss is gone' using errcode = '22023'; end if;
  delete from horsegpt.calendar_events where source_table = 'fund_losses' and source_id = p_id and status = 'open';
end $$;

-- Only a file the person asking put in their own private folder for losses can be added, so taking a photo off never touches another record's file.
create or replace function horsegpt.fund_photo_add(p_loss uuid, p_path text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  perform 1 from horsegpt.fund_losses l where l.id = p_loss and horsegpt.money_can(l.created_by, l.barn_id, true) for update;
  if not found then raise exception 'HG_NOT_FOUND: that loss is gone' using errcode = '22023'; end if;
  if p_path is null or p_path not like v_me::text || '/losses/%' or p_path like '%..%' or p_path like '%/' or not horsegpt.plain_path(p_path) then raise exception 'HG_NOT_ALLOWED: that file is not yours' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.fund_loss_photos h where h.loss_id = p_loss) >= horsegpt.setting_int('farmfund_photos_max') then raise exception 'HG_TOO_MANY: this loss has all the photos it can hold' using errcode = '22023'; end if;
  insert into horsegpt.fund_loss_photos (loss_id, created_by, file_path, file_name) values (p_loss, v_me, p_path, left(coalesce(nullif(btrim(p_name), ''), 'File'), 200)) returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.fund_photo_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.fund_loss_photos h using horsegpt.fund_losses l where h.id = p_id and l.id = h.loss_id and horsegpt.money_can(l.created_by, l.barn_id, true);
  if not found then raise exception 'HG_NOT_FOUND: that photo is gone' using errcode = '22023'; end if;
end $$;

-- A loss's photo opens for everyone who handles those books, not only for whoever took it, and its file can't be deleted, renamed, moved or written over while a loss holds it: a helper who leaves doesn't take the proof along.
create or replace function horsegpt.fund_file_open(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.fund_loss_photos h join horsegpt.fund_losses l on l.id = h.loss_id where h.file_path = p_name and horsegpt.money_can(l.created_by, l.barn_id, true));
$$;
create or replace function horsegpt.fund_file_free(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$ select not exists (select 1 from horsegpt.fund_loss_photos h where h.file_path = p_name); $$;
create policy horsegpt_records_fund_select on storage.objects for select to authenticated using (bucket_id = 'records' and horsegpt.fund_file_open(name));
create policy horsegpt_records_fund_kept on storage.objects as restrictive for delete to authenticated using (bucket_id <> 'records' or horsegpt.fund_file_free(name));
create policy horsegpt_records_fund_unchanged on storage.objects as restrictive for update to authenticated using (bucket_id <> 'records' or horsegpt.fund_file_free(name)) with check (bucket_id <> 'records' or horsegpt.fund_file_free(name));

-- What a loss keeps after it left the lists: the programs Admin has switched off that are still on a loss the person asking handles, and the names of the horses on one set of books' losses, also a horse since sold.
create or replace function horsegpt.fund_programs_kept()
returns setof horsegpt.fund_programs language sql stable security definer set search_path = '' as $$
  select f.* from horsegpt.fund_programs f where not f.active and exists (select 1 from horsegpt.fund_losses l where l.program_id = f.id and horsegpt.money_can(l.created_by, l.barn_id, true));
$$;
create or replace function horsegpt.fund_horse_names(p_owner uuid, p_barn uuid)
returns table (animal_id uuid, name text) language sql stable security definer set search_path = '' as $$
  select a.id, a.name from horsegpt.animals a where horsegpt.money_can(p_owner, p_barn, true)
     and a.id in (select l.animal_id from horsegpt.fund_losses l where (p_barn is null and l.barn_id is null and l.created_by = p_owner) or (p_barn is not null and l.barn_id = p_barn));
$$;

revoke all on function horsegpt.fund_programs_kept(), horsegpt.fund_horse_names(uuid, uuid), horsegpt.fund_horse_ok(uuid, uuid, uuid), horsegpt.fund_file_open(text), horsegpt.fund_file_free(text), horsegpt.fund_calendar(text, uuid, uuid, uuid, text, text, date, integer), horsegpt.fund_next_due(uuid), horsegpt.fund_loss_due(uuid, date), horsegpt.fund_application_save(uuid, jsonb), horsegpt.fund_packet_set(uuid, text, text, text[]),
  horsegpt.fund_paper_add(uuid, text), horsegpt.fund_paper_tick(uuid, boolean), horsegpt.fund_paper_drop(uuid), horsegpt.fund_application_drop(uuid), horsegpt.fund_loss_save(uuid, jsonb), horsegpt.fund_loss_drop(uuid), horsegpt.fund_photo_add(uuid, text, text), horsegpt.fund_photo_drop(uuid) from public, anon, authenticated;
grant execute on function horsegpt.fund_application_save(uuid, jsonb), horsegpt.fund_packet_set(uuid, text, text, text[]), horsegpt.fund_paper_add(uuid, text), horsegpt.fund_paper_tick(uuid, boolean), horsegpt.fund_paper_drop(uuid), horsegpt.fund_application_drop(uuid),
  horsegpt.fund_loss_save(uuid, jsonb), horsegpt.fund_loss_drop(uuid), horsegpt.fund_photo_add(uuid, text, text), horsegpt.fund_photo_drop(uuid), horsegpt.fund_file_open(text), horsegpt.fund_file_free(text), horsegpt.fund_programs_kept(), horsegpt.fund_horse_names(uuid, uuid) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('fund_applications', 'id', '{id}', 'financial_ledger_entry', 'fund_application', null, null, 'created_by', 'belongs_to', true, true, 'An application for a farm help program, made a node when first looked up'),
  ('fund_application_items', 'id', '{id}', 'financial_ledger_entry', 'fund_application_item', null, null, 'created_by', 'belongs_to', true, true, 'A paper an application needs, made a node when first looked up'),
  ('fund_losses', 'id', '{id}', 'financial_ledger_entry', 'fund_loss', null, null, 'created_by', 'belongs_to', true, true, 'A loss from a disaster, made a node when first looked up'),
  ('fund_loss_photos', 'id', '{id}', 'financial_ledger_entry', 'fund_loss_photo', null, null, 'created_by', 'belongs_to', true, true, 'A photo that proves a loss, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger fund_applications_node after delete on horsegpt.fund_applications for each row execute function core.sync_node_trigger();
create trigger fund_application_items_node after delete on horsegpt.fund_application_items for each row execute function core.sync_node_trigger();
create trigger fund_losses_node after delete on horsegpt.fund_losses for each row execute function core.sync_node_trigger();
create trigger fund_loss_photos_node after delete on horsegpt.fund_loss_photos for each row execute function core.sync_node_trigger();
