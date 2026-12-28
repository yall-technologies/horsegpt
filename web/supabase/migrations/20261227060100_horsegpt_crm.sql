-- A business page's people: followers who shared, clients and people the page adds itself, with notes, follow-ups, import and one message to followers.
-- Undo: supabase/undo/UNDO_20261227060100_horsegpt_crm.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('crm_people_max', '20000'::jsonb, false, false, 'How many people one business page can keep on its contact list.', 'integer', 10, 200000, null, false, 'People on a contact list', 'Business', 'people'),
  ('crm_import_rows', '2000'::jsonb, false, false, 'How many rows one spreadsheet can bring into a contact list.', 'integer', 10, 20000, null, false, 'Rows in one import', 'Business', 'rows'),
  ('crm_broadcasts_per_day', '2'::jsonb, false, false, 'How many messages one page can send all its followers in a day. They show in the app only.', 'integer', 0, 50, null, false, 'Messages to followers a day', 'Business', 'messages'),
  ('crm_broadcast_people_max', '20000'::jsonb, false, false, 'The most followers one message from a page is shown to.', 'integer', 10, 1000000, null, false, 'People one message reaches', 'Business', 'people'),
  ('crm_rows_shown', '100'::jsonb, false, false, 'How many people the contact list shows at a time.', 'integer', 10, 500, null, false, 'People on one screen', 'Business', 'people')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'crm', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('crm_people_max', 'crm_import_rows', 'crm_broadcasts_per_day', 'crm_broadcast_people_max', 'crm_rows_shown')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('crm_broadcasts', true, false, 'A page can send its followers a message in the app. No text or email is sent.'),
  ('crm_import', true, false, 'A page can bring its own contact list in from a spreadsheet.')
on conflict (key) do nothing;

create table if not exists horsegpt.crm_people (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  member_id uuid references auth.users (id) on delete cascade,
  name text check (name is null or char_length(btrim(name)) between 1 and 120),
  phone text check (phone is null or phone ~ '^[0-9]{7,15}$'),
  email text check (email is null or (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  stage text not null default 'new' check (stage in ('new', 'talking', 'customer', 'past')),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  source text not null default 'added' check (source in ('added', 'import', 'follower', 'client', 'site', 'question', 'offer')),
  about text check (about is null or char_length(about) <= 1000),
  do_not_contact boolean not null default false,
  next_on date,
  next_what text check (next_what is null or char_length(next_what) <= 200),
  hidden_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (page_id, member_id),
  -- A member's own details stay with the member: they are looked up while shared, never kept.
  check (member_id is null or (phone is null and email is null)),
  check (member_id is not null or name is not null)
);
create index if not exists crm_people_page_idx on horsegpt.crm_people (page_id, updated_at desc);
create index if not exists crm_people_due_idx on horsegpt.crm_people (page_id, next_on) where next_on is not null;
create unique index if not exists crm_people_phone_idx on horsegpt.crm_people (page_id, phone) where phone is not null;
create index if not exists crm_people_email_idx on horsegpt.crm_people (page_id, lower(email)) where email is not null;
create table if not exists horsegpt.crm_notes (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  person_id uuid not null references horsegpt.crm_people (id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'call', 'visit', 'sale', 'stage')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists crm_notes_person_idx on horsegpt.crm_notes (person_id, created_at desc);

alter table horsegpt.crm_broadcasts
  add column if not exists title text check (title is null or char_length(title) between 3 and 80),
  add column if not exists link text check (link is null or (link ~ '^/[A-Za-z0-9][^\s\\]*$' and char_length(link) <= 200)),
  add column if not exists reached integer not null default 0 check (reached >= 0),
  add column if not exists sent_at timestamptz;
create index if not exists crm_broadcasts_page_idx on horsegpt.crm_broadcasts (business_id, created_at desc);
create policy crm_broadcasts_desk on horsegpt.crm_broadcasts for select to authenticated using (business_id in (select horsegpt.my_page_ids()));
alter table horsegpt.crm_people enable row level security;
alter table horsegpt.crm_people force row level security;
alter table horsegpt.crm_notes enable row level security;
alter table horsegpt.crm_notes force row level security;
revoke all on horsegpt.crm_people, horsegpt.crm_notes from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.crm_people, horsegpt.crm_notes to service_role;
create policy crm_people_desk on horsegpt.crm_people for select to authenticated using (page_id in (select horsegpt.my_page_ids()));
grant select on horsegpt.crm_people to authenticated;
create policy crm_notes_desk on horsegpt.crm_notes for select to authenticated using (page_id in (select horsegpt.my_page_ids()));
grant select on horsegpt.crm_notes to authenticated;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('crm_people', 'id', '{id}', 'person', 'crm_person', null, null, 'created_by', 'created_by', true, true, 'Somebody on a business page''s own contact list. A member''s phone and email are never copied here. They show only while the member shares them.'),
  ('crm_notes', 'id', '{id}', 'document_artifact', 'crm_note', null, null, 'created_by', 'created_by', true, true, 'A note, call, visit or sale a page''s team wrote about somebody on its list. Only the team reads it.')
on conflict (home_table) do nothing;
create trigger crm_people_node after delete on horsegpt.crm_people for each row execute function core.sync_node_trigger();
comment on table horsegpt.crm_people is 'Somebody on a business page''s own contact list. A member''s phone and email are never copied here. They show only while the member shares them.';
create trigger crm_notes_node after delete on horsegpt.crm_notes for each row execute function core.sync_node_trigger();
comment on table horsegpt.crm_notes is 'A note, call, visit or sale a page''s team wrote about somebody on its list. Only the team reads it.';

-- Digits only, with the US 1 in front of ten digits, so the same phone typed two ways is one person.
create or replace function horsegpt.crm_digits(p_phone text) returns text
language sql immutable set search_path = '' as $$
  select case when d ~ '^[0-9]{10}$' then '1' || d when d ~ '^[0-9]{7,15}$' then d end from (select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as d) x;
$$;

-- The stage 'off' asks for the people taken off the list, who are kept and can be put back.
-- The whole list in one read: kept people, followers who share their contact right now, and clients on the page's team.
-- A member's phone and email come from their account only while they share them with this page.
create or replace function horsegpt.crm_list(p_page uuid, p_q text default null, p_stage text default null, p_tag text default null, p_due boolean default false, p_skip integer default 0, p_limit integer default null)
returns table (id uuid, member_id uuid, name text, phone text, email text, stage text, tags text[], source text, do_not_contact boolean, next_on date, next_what text, shares boolean, texts boolean, emails boolean, follows boolean, since timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  return query
  with sharing as (select c.user_id, c.shared_at from horsegpt.follow_contacts c where c.profile_id = p_page and horsegpt.contact_shared(c.user_id, p_page)),
  members as (
    select s.user_id as who, 'follower'::text as src, s.shared_at as at from sharing s
    union all select b.user_id, 'client', b.accepted_at from horsegpt.barn_members b where b.barn_id = p_page and b.role = 'client' and b.accepted_at is not null and b.removed_at is null),
  everyone as (
    select k.id, k.member_id, k.name, k.phone, k.email, k.stage, k.tags, k.source, k.do_not_contact, k.next_on, k.next_what, k.created_at as at from horsegpt.crm_people k where k.page_id = p_page and (k.hidden_at is not null) = (coalesce(p_stage, '') = 'off')
    union all
    select null, m.who, null, null, null, case when m.src = 'client' then 'customer' else 'new' end, '{}'::text[], m.src, false, null, null, m.at
      from (select distinct on (x.who) x.* from members x order by x.who, x.src) m
     where coalesce(p_stage, '') <> 'off' and not exists (select 1 from horsegpt.crm_people k where k.page_id = p_page and k.member_id = m.who and k.hidden_at is null)),
  full_list as (
    select e.id, e.member_id, case when e.member_id is null then e.name when s.user_id is not null then a.first_name || ' ' || a.last_name else horsegpt.safe_name(e.member_id) end as name,
           case when s.user_id is not null then u.phone::text else e.phone end as phone, case when s.user_id is not null then u.email::text else e.email end as email,
           e.stage, e.tags, e.source, e.do_not_contact, e.next_on, e.next_what, s.user_id is not null as shares, coalesce(y.tcpa_ok, false) as texts, coalesce(y.canspam_ok, false) as emails,
           exists (select 1 from horsegpt.follows f where f.follower = e.member_id and f.target_kind = 'profile' and f.target_id = p_page) as follows, e.at
      from everyone e
      left join sharing s on s.user_id = e.member_id
      left join horsegpt.accounts a on a.user_id = e.member_id
      left join auth.users u on u.id = s.user_id
      left join lateral (select k.tcpa_ok, k.canspam_ok from horsegpt_lockbox.crm_contact_consents k where k.member_id = s.user_id and k.business_id = p_page order by k.logged_at desc limit 1) y on true)
  select l.id, l.member_id, l.name, l.phone, l.email, l.stage, l.tags, l.source, l.do_not_contact, l.next_on, l.next_what, l.shares, l.texts, l.emails, l.follows, l.at, count(*) over ()
    from full_list l
   where (p_stage is null or p_stage = 'off' or l.stage = p_stage) and (p_tag is null or p_tag = any (l.tags)) and (not coalesce(p_due, false) or l.next_on <= horsegpt.day_first())
     and (nullif(btrim(coalesce(p_q, '')), '') is null or position(lower(btrim(p_q)) in lower(coalesce(l.name, '') || ' ' || coalesce(l.email, ''))) > 0
          or (length(regexp_replace(p_q, '[^0-9]', '', 'g')) >= 3 and position(regexp_replace(p_q, '[^0-9]', '', 'g') in coalesce(l.phone, '')) > 0))
   order by case when coalesce(p_due, false) then l.next_on end nulls last, l.at desc nulls last, l.name, l.id, l.member_id
   offset greatest(coalesce(p_skip, 0), 0) limit least(greatest(coalesce(p_limit, horsegpt.setting_int('crm_rows_shown', 100)), 1), 20000);
end $$;

-- Whether a member may be put on a page's list at all: they follow it, are its client, asked it something or saved its offer.
create or replace function horsegpt.crm_knows(p_page uuid, p_member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.follows f where f.follower = p_member and f.target_kind = 'profile' and f.target_id = p_page)
      or exists (select 1 from horsegpt.barn_members b where b.barn_id = p_page and b.user_id = p_member and b.accepted_at is not null and b.removed_at is null)
      or exists (select 1 from horsegpt.business_ai_questions q where q.business_id = p_page and q.user_id = p_member)
      or exists (select 1 from horsegpt.page_offer_uses u where u.page_id = p_page and u.user_id = p_member);
$$;

create or replace function horsegpt.crm_save(p_page uuid, p_person uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_member uuid := (p ->> 'member_id')::uuid; v_old text; v_phone text := horsegpt.crm_digits(p ->> 'phone'); v_email text := nullif(lower(btrim(coalesce(p ->> 'email', ''))), '');
  v_max int := horsegpt.setting_int('crm_people_max', 20000); v_tags text[]; v_was horsegpt.crm_people%rowtype;
begin
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p ->> 'phone', '')), '') is not null and v_phone is null then raise exception 'HG_BAD_PHONE' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct t), '{}') into v_tags from (select lower(left(btrim(x), 30)) as t from jsonb_array_elements_text(coalesce(p -> 'tags', '[]')) x where btrim(x) <> '' limit 20) y;
  if p_person is null then
    perform pg_advisory_xact_lock(hashtextextended('crm_save' || p_page::text, 0));
    if (select count(*) from horsegpt.crm_people k where k.page_id = p_page and k.hidden_at is null) >= v_max then raise exception 'HG_RATE_LIMIT: % at most', v_max using errcode = '54000'; end if;
    if v_member is not null then
      if not horsegpt.crm_knows(p_page, v_member) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
      insert into horsegpt.crm_people (page_id, member_id, stage, source, created_by) values (p_page, v_member, coalesce(p ->> 'stage', 'new'), coalesce(p ->> 'source', 'follower'), (select auth.uid()))
      on conflict (page_id, member_id) do update set updated_at = now(), hidden_at = null returning id into v_id;
      return v_id;
    end if;
    if exists (select 1 from horsegpt.crm_people k where k.page_id = p_page and k.hidden_at is null and ((v_phone is not null and k.phone = v_phone) or (v_email is not null and lower(k.email) = v_email))) then
      raise exception 'HG_ALREADY_ON_LIST' using errcode = '22023';
    end if;
    -- Somebody taken off earlier comes back with their notes, as they are written now. What was written before goes in a note.
    select * into v_was from horsegpt.crm_people k where k.page_id = p_page and k.hidden_at is not null and ((v_phone is not null and k.phone = v_phone) or (v_email is not null and lower(k.email) = v_email)) order by k.phone = v_phone desc nulls last limit 1 for update;
    if v_was.id is not null then
      update horsegpt.crm_people k set hidden_at = null, name = btrim(p ->> 'name'), phone = coalesce(v_phone, k.phone), email = coalesce(v_email, k.email), stage = coalesce(p ->> 'stage', k.stage),
        tags = (select coalesce(array_agg(t), '{}') from (select distinct unnest(k.tags || v_tags) as t limit 20) x), about = coalesce(nullif(btrim(coalesce(p ->> 'about', '')), ''), k.about), updated_at = now() where k.id = v_was.id;
      perform horsegpt.crm_keep_words(v_was.id, p_page, 'Back on the list. Written before:', case when v_was.name <> btrim(p ->> 'name') then v_was.name end, case when v_was.phone <> v_phone then v_was.phone end,
        case when lower(v_was.email) <> v_email then v_was.email end, case when v_was.about <> btrim(p ->> 'about') and btrim(p ->> 'about') <> '' then v_was.about end);
      return v_was.id;
    end if;
    insert into horsegpt.crm_people (page_id, name, phone, email, stage, tags, source, about, created_by)
    values (p_page, btrim(p ->> 'name'), v_phone, v_email, coalesce(p ->> 'stage', 'new'), v_tags, coalesce(p ->> 'source', 'added'), nullif(btrim(coalesce(p ->> 'about', '')), ''), (select auth.uid())) returning id into v_id;
    return v_id;
  end if;
  select k.stage, k.member_id into v_old, v_member from horsegpt.crm_people k where k.id = p_person and k.page_id = p_page for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if v_member is null and exists (select 1 from horsegpt.crm_people k where k.page_id = p_page and k.id <> p_person and ((v_phone is not null and k.phone = v_phone) or (v_email is not null and lower(k.email) = v_email))) then
    raise exception 'HG_ALREADY_ON_LIST' using errcode = '22023';
  end if;
  update horsegpt.crm_people k set
     name = case when v_member is null then btrim(p ->> 'name') end, phone = case when v_member is null then v_phone end, email = case when v_member is null then v_email end,
     stage = coalesce(p ->> 'stage', k.stage), tags = v_tags, about = nullif(btrim(coalesce(p ->> 'about', '')), ''), do_not_contact = coalesce((p ->> 'do_not_contact')::boolean, false),
     next_on = (nullif(p ->> 'next_on', ''))::date, next_what = nullif(btrim(coalesce(p ->> 'next_what', '')), ''), updated_at = now()
   where k.id = p_person;
  if v_old is distinct from coalesce(p ->> 'stage', v_old) then
    insert into horsegpt.crm_notes (page_id, person_id, kind, body, created_by) values (p_page, p_person, 'stage', v_old || ' > ' || (p ->> 'stage'), (select auth.uid()));
  end if;
  return p_person;
end $$;

create or replace function horsegpt.crm_note_add(p_person uuid, p_kind text, p_body text, p_next_on date default null, p_next_what text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_page uuid; v_id uuid;
begin
  select k.page_id into v_page from horsegpt.crm_people k where k.id = p_person;
  if v_page is null or not horsegpt.speaks_for_page(v_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_kind not in ('note', 'call', 'visit', 'sale') then raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
  insert into horsegpt.crm_notes (page_id, person_id, kind, body, created_by) values (v_page, p_person, p_kind, btrim(p_body), (select auth.uid())) returning id into v_id;
  update horsegpt.crm_people k set updated_at = now(), next_on = p_next_on, next_what = nullif(btrim(coalesce(p_next_what, '')), '') where k.id = p_person;
  return v_id;
end $$;

-- Taking somebody off hides them. Their name, phone, email and notes are kept, and putting them back shows it all again.
create or replace function horsegpt.crm_drop(p_person uuid, p_back boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.crm_people k set hidden_at = case when not coalesce(p_back, false) then coalesce(k.hidden_at, now()) end, updated_at = now() where k.id = p_person and horsegpt.speaks_for_page(k.page_id);
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;

-- Two rows for one person become one: the notes, ProDesk horses and stops, and website messages move over, blanks are filled, a "do not contact" on either stays.
-- Names, phones and emails are never lost: what a row can't hold any more is written down as a note on it.
create or replace function horsegpt.crm_keep_words(p_person uuid, p_page uuid, p_why text, p_name text, p_phone text, p_email text, p_about text) returns void
language sql security definer set search_path = '' as $$
  insert into horsegpt.crm_notes (page_id, person_id, kind, body, created_by)
  select p_page, p_person, 'note', p_why || chr(10) || w.words, (select auth.uid())
    from (select concat_ws(chr(10), 'Name: ' || p_name, 'Phone: ' || p_phone, 'Email: ' || p_email, 'About: ' || p_about) as words) w where w.words <> '';
$$;

create or replace function horsegpt.crm_merge(p_keep uuid, p_gone uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a horsegpt.crm_people%rowtype; b horsegpt.crm_people%rowtype; v_about text; v_long boolean;
begin
  select * into a from horsegpt.crm_people k where k.id = p_keep and k.hidden_at is null for update;
  select * into b from horsegpt.crm_people k where k.id = p_gone and k.hidden_at is null for update;
  if a.id is null or b.id is null or a.id = b.id or a.page_id <> b.page_id or not horsegpt.speaks_for_page(a.page_id) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if b.member_id is not null then raise exception 'HG_KEEP_MEMBER' using errcode = '22023'; end if;
  v_about := concat_ws(chr(10), a.about, b.about); v_long := char_length(v_about) > 1000;
  update horsegpt.crm_notes n set person_id = a.id where n.person_id = b.id;
  update horsegpt.pro_horses h set person_id = a.id where h.person_id = b.id;
  update horsegpt.pro_stops s set person_id = a.id where s.person_id = b.id;
  update horsegpt.site_leads l set person_id = a.id where l.person_id = b.id;
  delete from horsegpt.crm_people k where k.id = b.id;
  update horsegpt.crm_people k set phone = case when k.member_id is null then coalesce(k.phone, b.phone) end, email = case when k.member_id is null then coalesce(k.email, b.email) end,
     tags = (select coalesce(array_agg(t), '{}') from (select distinct unnest(k.tags || b.tags) as t limit 20) x), about = case when v_long then k.about else nullif(v_about, '') end,
     do_not_contact = k.do_not_contact or b.do_not_contact, next_on = coalesce(k.next_on, b.next_on), next_what = coalesce(k.next_what, b.next_what), updated_at = now() where k.id = a.id;
  perform horsegpt.crm_keep_words(a.id, a.page_id, 'Joined with somebody else on the list.', case when b.name is distinct from a.name then b.name end,
    case when a.member_id is not null or a.phone <> b.phone then b.phone end, case when a.member_id is not null or a.email <> b.email then b.email end, case when v_long then b.about end);
end $$;

-- Rows from the owner's spreadsheet. A phone or email already on the list, or twice in the file, is skipped and counted.
create or replace function horsegpt.crm_import(p_page uuid, p_rows jsonb) returns table (added integer, already integer, unreadable integer)
language plpgsql security definer set search_path = '' as $$
declare v_max int := horsegpt.setting_int('crm_people_max', 20000); v_rows int := horsegpt.setting_int('crm_import_rows', 2000); r jsonb; v_name text; v_phone text; v_email text; n_add int := 0; n_dup int := 0; n_bad int := 0; v_have int;
begin
  if not horsegpt.flag_on('crm_import') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > v_rows then raise exception 'HG_RATE_LIMIT: % at most', v_rows using errcode = '54000'; end if;
  perform pg_advisory_xact_lock(hashtextextended('crm_save' || p_page::text, 0));
  select count(*) into v_have from horsegpt.crm_people k where k.page_id = p_page and k.hidden_at is null;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_name := nullif(left(btrim(coalesce(r ->> 'name', '')), 120), ''); v_phone := horsegpt.crm_digits(r ->> 'phone'); v_email := nullif(lower(btrim(coalesce(r ->> 'email', ''))), '');
    if v_email is not null and (length(v_email) > 200 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then v_email := null; end if;
    if v_name is null or (v_phone is null and v_email is null) then n_bad := n_bad + 1; continue; end if;
    if exists (select 1 from horsegpt.crm_people k where k.page_id = p_page and ((v_phone is not null and k.phone = v_phone) or (v_email is not null and lower(k.email) = v_email))) then n_dup := n_dup + 1; continue; end if;
    if v_have + n_add >= v_max then raise exception 'HG_RATE_LIMIT: % at most', v_max using errcode = '54000'; end if;
    insert into horsegpt.crm_people (page_id, name, phone, email, source, tags, about, created_by)
    values (p_page, v_name, v_phone, v_email, 'import', case when nullif(btrim(coalesce(r ->> 'tag', '')), '') is null then '{}' else array[lower(left(btrim(r ->> 'tag'), 30))] end, nullif(left(btrim(coalesce(r ->> 'about', '')), 1000), ''), (select auth.uid()));
    n_add := n_add + 1;
  end loop;
  return query select n_add, n_dup, n_bad;
end $$;

-- One message to every grown-up who follows the page, in the app only. Riders under 18 are left out. Mutes and each member's own notice choices are kept by notify().
create or replace function horsegpt.crm_broadcast(p_page uuid, p_title text, p_body text, p_link text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_n int := 0; r record; v_page record; v_max int := horsegpt.setting_int('crm_broadcasts_per_day', 2);
begin
  if not horsegpt.flag_on('crm_broadcasts') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('crm_broadcast' || p_page::text, 0));
  if (select count(*) from horsegpt.crm_broadcasts b where b.business_id = p_page and b.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_DAY_LIMIT' using errcode = '54000'; end if;
  select p.name, p.slug into v_page from horsegpt.profiles p where p.id = p_page;
  insert into horsegpt.crm_broadcasts (business_id, created_by, channel, title, body, link, status, sent_at) values (p_page, (select auth.uid()), 'in_app', btrim(p_title), btrim(p_body), p_link, 'sent', now()) returning id into v_id;
  for r in select f.follower from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = p_page and not horsegpt.is_minor_account(f.follower)
            and not exists (select 1 from horsegpt.crm_people k where k.page_id = p_page and k.member_id = f.follower and k.do_not_contact)
          order by f.created_at limit horsegpt.setting_int('crm_broadcast_people_max', 20000) loop
    if horsegpt.notify(r.follower, 'follows', 'page_message', v_page.name || ': ' || btrim(p_title), btrim(p_body), coalesce(p_link, '/profiles/' || v_page.slug), (select auth.uid()), 'crm_broadcast', v_id) is not null then v_n := v_n + 1; end if;
  end loop;
  update horsegpt.crm_broadcasts set reached = v_n where id = v_id;
  return v_n;
end $$;

create or replace function horsegpt.crm_board(p_page uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  return (select jsonb_build_object('kept', count(*), 'due', count(*) filter (where k.next_on <= horsegpt.day_first()), 'new', count(*) filter (where k.stage = 'new'), 'talking', count(*) filter (where k.stage = 'talking'),
    'customer', count(*) filter (where k.stage = 'customer'), 'past', count(*) filter (where k.stage = 'past'),
    'tags', (select coalesce(jsonb_agg(t order by t), '[]') from (select distinct unnest(x.tags) as t from horsegpt.crm_people x where x.page_id = p_page and x.hidden_at is null limit 60) y),
    'off', (select count(*) from horsegpt.crm_people x where x.page_id = p_page and x.hidden_at is not null)) from horsegpt.crm_people k where k.page_id = p_page and k.hidden_at is null);
end $$;

revoke all on function horsegpt.crm_digits(text) from public, anon, authenticated;
grant execute on function horsegpt.crm_digits(text) to authenticated, service_role;
revoke all on function horsegpt.crm_list(uuid, text, text, text, boolean, integer, integer) from public, anon, authenticated;
grant execute on function horsegpt.crm_list(uuid, text, text, text, boolean, integer, integer) to authenticated, service_role;
revoke all on function horsegpt.crm_knows(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.crm_knows(uuid, uuid) to service_role;
revoke all on function horsegpt.crm_save(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function horsegpt.crm_save(uuid, uuid, jsonb) to authenticated, service_role;
revoke all on function horsegpt.crm_note_add(uuid, text, text, date, text) from public, anon, authenticated;
grant execute on function horsegpt.crm_note_add(uuid, text, text, date, text) to authenticated, service_role;
revoke all on function horsegpt.crm_drop(uuid, boolean) from public, anon, authenticated;
grant execute on function horsegpt.crm_drop(uuid, boolean) to authenticated, service_role;
revoke all on function horsegpt.crm_keep_words(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.crm_keep_words(uuid, uuid, text, text, text, text, text) to service_role;
revoke all on function horsegpt.crm_merge(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.crm_merge(uuid, uuid) to authenticated, service_role;
revoke all on function horsegpt.crm_import(uuid, jsonb) from public, anon, authenticated;
grant execute on function horsegpt.crm_import(uuid, jsonb) to authenticated, service_role;
revoke all on function horsegpt.crm_broadcast(uuid, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.crm_broadcast(uuid, text, text, text) to authenticated, service_role;
revoke all on function horsegpt.crm_board(uuid) from public, anon, authenticated;
grant execute on function horsegpt.crm_board(uuid) to authenticated, service_role;
