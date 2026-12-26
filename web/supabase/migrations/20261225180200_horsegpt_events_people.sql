-- What members add around an event: questions to the office, corrections, arena reviews, invites, who is going, rides to the show, and entries made somewhere else.
-- Additive. Undo: supabase/undo/UNDO_20261225180200_horsegpt_events_people.sql

create table if not exists horsegpt.event_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  asked_by uuid references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 500),
  answer text check (char_length(btrim(answer)) between 1 and 1000),
  answered_by uuid references auth.users (id) on delete set null,
  answered_at timestamptz,
  from_office boolean not null default false,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists event_questions_event_idx on horsegpt.event_questions (event_id, created_at desc);
create index if not exists event_questions_by_idx on horsegpt.event_questions (asked_by, created_at desc);
comment on table horsegpt.event_questions is 'Questions about an event that every member can read, and the answers.';

create table if not exists horsegpt.event_edits (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  sent_by uuid references auth.users (id) on delete cascade,
  field text not null check (field in ('name', 'starts_on', 'ends_on', 'venue', 'address', 'city', 'state', 'enter_how', 'contact', 'producer_name', 'entries_open_at', 'entries_close_at', 'cancelled', 'report')),
  value text not null check (char_length(btrim(value)) between 1 and 300),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'taken', 'declined')),
  old_value text,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists event_edits_once_idx on horsegpt.event_edits (event_id, field, lower(value)) where status = 'open' and field <> 'report';
create index if not exists event_edits_by_idx on horsegpt.event_edits (sent_by, created_at desc);
comment on table horsegpt.event_edits is 'Corrections and problems members sent about an event, and what was decided.';

create table if not exists horsegpt.event_edit_votes (
  id uuid primary key default gen_random_uuid(),
  edit_id uuid not null references horsegpt.event_edits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (edit_id, user_id)
);
create index if not exists event_edit_votes_user_idx on horsegpt.event_edit_votes (user_id);
comment on table horsegpt.event_edit_votes is 'Members who say a correction is right. Others see only how many.';

create table if not exists horsegpt.event_venue_reviews (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references horsegpt.event_venues (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  ground smallint check (ground between 1 and 5),
  body text check (char_length(body) <= 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue_id, user_id)
);
create index if not exists event_venue_reviews_user_idx on horsegpt.event_venue_reviews (user_id, created_at desc);
comment on table horsegpt.event_venue_reviews is 'What members who entered at an arena say about it: the place, the ground, a few words.';

create table if not exists horsegpt.event_invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, from_user, to_user), check (from_user <> to_user)
);
create index if not exists event_invites_to_idx on horsegpt.event_invites (to_user, created_at desc);
create index if not exists event_invites_from_idx on horsegpt.event_invites (from_user, created_at desc);
comment on table horsegpt.event_invites is 'Who asked whom along to an event. It carries no written message.';

create table if not exists horsegpt.outside_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid references horsegpt.events (id) on delete set null,
  event_name text not null check (char_length(btrim(event_name)) between 2 and 160),
  starts_on date not null,
  place text check (char_length(place) <= 160),
  class_name text check (char_length(class_name) <= 120),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  horse_name text check (char_length(horse_name) <= 120),
  rider_name text check (char_length(rider_name) <= 120),
  fee_cents integer check (fee_cents between 0 and 100000000),
  status text not null default 'entered' check (status in ('planned', 'entered', 'paid', 'scratched')),
  run_at timestamptz,
  draw_position integer check (draw_position between 1 and 5000),
  confirmation text check (char_length(confirmation) <= 80),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists outside_entries_user_idx on horsegpt.outside_entries (user_id, starts_on desc);
create index if not exists outside_entries_event_idx on horsegpt.outside_entries (event_id) where event_id is not null;
create index if not exists outside_entries_animal_idx on horsegpt.outside_entries (animal_id) where animal_id is not null;
comment on table horsegpt.outside_entries is 'Entries a member made by phone, mail or another site, written down so their calendar and season total are whole. Only they read them.';

alter table horsegpt.event_rsvps add column if not exists show_name boolean not null default true;
grant insert (show_name), update (show_name) on horsegpt.event_rsvps to authenticated;
alter table horsegpt.haul_posts add column if not exists event_id uuid references horsegpt.events (id) on delete set null;
create index if not exists haul_posts_event_idx on horsegpt.haul_posts (event_id, leave_on) where event_id is not null;

alter table horsegpt.event_questions enable row level security;
alter table horsegpt.event_questions force row level security;
alter table horsegpt.event_edits enable row level security;
alter table horsegpt.event_edits force row level security;
alter table horsegpt.event_edit_votes enable row level security;
alter table horsegpt.event_edit_votes force row level security;
alter table horsegpt.event_venue_reviews enable row level security;
alter table horsegpt.event_venue_reviews force row level security;
alter table horsegpt.event_invites enable row level security;
alter table horsegpt.event_invites force row level security;
alter table horsegpt.outside_entries enable row level security;
alter table horsegpt.outside_entries force row level security;

create policy event_questions_read on horsegpt.event_questions for select to authenticated
  using (asked_by = (select auth.uid()) or horsegpt.can_staff_event(event_id)
         or (hidden_at is null and horsegpt.can_view_event(event_id) and not horsegpt.blocked_either(asked_by)));
-- The note, the sender and who decided are for the sender and the office only. Everyone else sees an open correction through event_edits_open.
create policy event_edits_read on horsegpt.event_edits for select to authenticated
  using (sent_by = (select auth.uid()) or horsegpt.can_run_event(event_id));
create policy event_edit_votes_mine on horsegpt.event_edit_votes for select to authenticated using (user_id = (select auth.uid()));
create policy event_venue_reviews_read on horsegpt.event_venue_reviews for select to authenticated
  using (user_id = (select auth.uid()) or (select horsegpt.is_admin()) or (hidden_at is null and (select horsegpt.is_member()) and not horsegpt.blocked_either(user_id)));
create policy event_invites_read on horsegpt.event_invites for select to authenticated using ((select auth.uid()) in (from_user, to_user));
create policy outside_entries_mine on horsegpt.outside_entries for select to authenticated using (user_id = (select auth.uid()));

revoke all on horsegpt.event_questions, horsegpt.event_edits, horsegpt.event_edit_votes, horsegpt.event_venue_reviews, horsegpt.event_invites, horsegpt.outside_entries from public, anon, authenticated;
grant select on horsegpt.event_questions, horsegpt.event_edits, horsegpt.event_edit_votes, horsegpt.event_venue_reviews, horsegpt.event_invites, horsegpt.outside_entries to authenticated;
grant select, insert, update, delete on horsegpt.event_questions, horsegpt.event_edits, horsegpt.event_edit_votes, horsegpt.event_venue_reviews, horsegpt.event_invites, horsegpt.outside_entries to service_role;

-- True when somebody runs the event here, so members no longer decide for it.
create or replace function horsegpt.event_has_office(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.events e where e.id = p_event and e.owner_id is not null)
      or exists (select 1 from horsegpt.event_staff s where s.event_id = p_event and s.role = 'secretary');
$$;

-- ---------- Questions ----------
create or replace function horsegpt.event_question_ask(p_event uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; e record; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('event_questions') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  select x.name, x.slug, x.owner_id into e from horsegpt.events x where x.id = p_event and x.status <> 'draft';
  if not found or not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if e.owner_id is not null and horsegpt.blocked_either(e.owner_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_questions q where q.asked_by = v_me and q.created_at > now() - interval '1 day') >= horsegpt.setting_int('event_questions_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('event_questions_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.event_questions (event_id, asked_by, body) values (p_event, v_me, btrim(p_body)) returning id into v_id;
  for r in select e.owner_id uid where e.owner_id is not null union select s.user_id from horsegpt.event_staff s where s.event_id = p_event and s.role = 'secretary' loop
    perform horsegpt.notify(r.uid, 'comments', 'event_question', 'Question about ' || e.name, left(btrim(p_body), 200), '/events/' || e.slug || '#questions', v_me, 'event', p_event);
  end loop;
  return v_id;
end $$;

-- The office answers its own event. Where nobody runs the event here, any member who knows can answer.
create or replace function horsegpt.event_question_answer(p_question uuid, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); q horsegpt.event_questions%rowtype; v_staff boolean; e record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into q from horsegpt.event_questions where id = p_question for update;
  if not found or not horsegpt.can_view_event(q.event_id) or horsegpt.blocked_either(q.asked_by) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  v_staff := horsegpt.can_staff_event(q.event_id);
  if not v_staff and (horsegpt.event_has_office(q.event_id) or q.hidden_at is not null) then raise exception 'HG_OFFICE_ONLY' using errcode = '42501'; end if;
  if q.answer is not null and not v_staff and q.answered_by is distinct from v_me then raise exception 'HG_ANSWERED' using errcode = '22023'; end if;
  update horsegpt.event_questions set answer = btrim(p_answer), answered_by = v_me, answered_at = now(), from_office = v_staff where id = p_question;
  select x.name, x.slug into e from horsegpt.events x where x.id = q.event_id;
  perform horsegpt.notify(q.asked_by, 'comments', 'event_answer', 'Your question about ' || e.name || ' was answered', left(btrim(p_answer), 200), '/events/' || e.slug || '#questions', v_me, 'event', q.event_id);
end $$;

-- The asker can take a question back; the office and staff can hide one.
create or replace function horsegpt.event_question_drop(p_question uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare q horsegpt.event_questions%rowtype;
begin
  select * into q from horsegpt.event_questions where id = p_question;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if q.asked_by = (select auth.uid()) then delete from horsegpt.event_questions where id = p_question;
  elsif horsegpt.can_staff_event(q.event_id) then update horsegpt.event_questions set hidden_at = now() where id = p_question;
  else raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.event_questions_list(p_event uuid)
returns table (id uuid, body text, asked_name text, mine boolean, answer text, answered_name text, from_office boolean, can_answer boolean, can_drop boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select q.id, q.body, horsegpt.display_name(q.asked_by), q.asked_by = (select auth.uid()), q.answer, horsegpt.display_name(q.answered_by), q.from_office,
         v.staff or (not v.office and (q.answer is null or q.answered_by = (select auth.uid()))), v.staff or q.asked_by = (select auth.uid()), q.created_at
    from horsegpt.event_questions q, (select horsegpt.can_staff_event(p_event) staff, horsegpt.event_has_office(p_event) office, horsegpt.can_view_event(p_event) seen) v
   where q.event_id = p_event and v.seen and q.hidden_at is null and not horsegpt.blocked_either(q.asked_by)
   order by q.created_at desc limit 200;
$$;

-- ---------- Corrections ----------
create or replace function horsegpt.event_edit_put(p_edit uuid, p_by uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.event_edits%rowtype; v_old text;
begin
  select * into d from horsegpt.event_edits where id = p_edit and status = 'open' for update;
  if not found then return; end if;
  if d.field <> 'report' then
    select case d.field when 'cancelled' then e.status else to_jsonb(e) ->> d.field end into v_old from horsegpt.events e where e.id = d.event_id;
    perform set_config('horsegpt.event_intake', 'on', true);
    update horsegpt.events e set corrected = true,
        name = case d.field when 'name' then d.value else e.name end,
        starts_on = case d.field when 'starts_on' then d.value::date else e.starts_on end,
        ends_on = case d.field when 'ends_on' then d.value::date when 'starts_on' then case when e.ends_on < d.value::date then null else e.ends_on end else e.ends_on end,
        venue = case d.field when 'venue' then d.value else e.venue end, address = case d.field when 'address' then d.value else e.address end,
        city = case d.field when 'city' then d.value else e.city end, state = case d.field when 'state' then upper(d.value) else e.state end,
        lat = case when d.field in ('city', 'state', 'address') then null else e.lat end, lng = case when d.field in ('city', 'state', 'address') then null else e.lng end,
        place_looked_at = case when d.field in ('city', 'state', 'address') then null else e.place_looked_at end,
        enter_how = case d.field when 'enter_how' then d.value else e.enter_how end, contact = case d.field when 'contact' then d.value else e.contact end,
        producer_name = case d.field when 'producer_name' then d.value else e.producer_name end,
        entries_open_at = case d.field when 'entries_open_at' then d.value::timestamptz else e.entries_open_at end,
        entries_close_at = case d.field when 'entries_close_at' then d.value::timestamptz else e.entries_close_at end,
        status = case when d.field = 'cancelled' then 'cancelled' else e.status end
     where e.id = d.event_id;
    perform set_config('horsegpt.event_intake', 'off', true);
  end if;
  update horsegpt.event_edits set status = 'taken', old_value = v_old, decided_by = p_by, decided_at = now() where id = p_edit;
  perform horsegpt.notify(d.sent_by, 'comments', 'event_edit_taken', 'Your correction is in', null, '/events/' || (select x.slug from horsegpt.events x where x.id = d.event_id), p_by, 'event', d.event_id);
end $$;

create or replace function horsegpt.event_edit_agree(p_edit uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); d horsegpt.event_edits%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into d from horsegpt.event_edits where id = p_edit and status = 'open' and field <> 'report' for update;
  if not found or not horsegpt.can_view_event(d.event_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if d.sent_by = v_me then raise exception 'HG_OWN' using errcode = '22023'; end if;
  insert into horsegpt.event_edit_votes (edit_id, user_id) values (p_edit, v_me) on conflict do nothing;
  if not horsegpt.event_has_office(d.event_id)
     and (select count(*) from horsegpt.event_edit_votes v where v.edit_id = p_edit) >= horsegpt.setting_int('event_edit_confirms') then
    perform horsegpt.event_edit_put(p_edit, null);
    return true;
  end if;
  return false;
end $$;

create or replace function horsegpt.event_edit_send(p_event uuid, p_field text, p_value text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_same uuid; v text := btrim(coalesce(p_value, '')); r record; e record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('event_member_edits') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select x.name, x.slug, x.starts_on, x.entries_open_at, x.entries_close_at into e from horsegpt.events x where x.id = p_event;
  if (p_field in ('starts_on', 'ends_on') and v !~ '^\d{4}-\d{2}-\d{2}$') or (p_field = 'state' and v !~* '^[a-z]{2}$')
     or (p_field in ('entries_open_at', 'entries_close_at') and v !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}') or (p_field in ('name', 'venue') and char_length(v) not between 2 and 160)
     or (p_field = 'city' and char_length(v) > 80) or (p_field = 'address' and char_length(v) > 200) or (p_field = 'producer_name' and char_length(v) > 160)
     or (p_field = 'ends_on' and v::date < e.starts_on) or (p_field = 'entries_close_at' and v::timestamptz < e.entries_open_at) or (p_field = 'entries_open_at' and v::timestamptz > e.entries_close_at) then
    raise exception 'HG_BAD_VALUE' using errcode = '22023';
  end if;
  if p_field = 'name' and horsegpt.event_name_blocked(v) then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_edits x where x.sent_by = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('event_edits_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('event_edits_per_day') using errcode = '54000';
  end if;
  select x.id into v_same from horsegpt.event_edits x where x.event_id = p_event and x.field = p_field and lower(x.value) = lower(v) and x.status = 'open' and p_field <> 'report';
  if v_same is not null then
    if exists (select 1 from horsegpt.event_edits x where x.id = v_same and x.sent_by = v_me) then return 'sent'; end if;
    return case when horsegpt.event_edit_agree(v_same) then 'taken' else 'agreed' end;
  end if;
  insert into horsegpt.event_edits (event_id, sent_by, field, value, note) values (p_event, v_me, p_field, v, nullif(left(btrim(coalesce(p_note, '')), 500), '')) returning id into v_id;
  if p_field <> 'report' and horsegpt.can_run_event(p_event) then perform horsegpt.event_edit_put(v_id, v_me); return 'taken'; end if;
  for r in select x.owner_id uid from horsegpt.events x where x.id = p_event and x.owner_id is not null
           union select s.user_id from horsegpt.event_staff s where s.event_id = p_event and s.role = 'secretary' loop
    perform horsegpt.notify(r.uid, 'comments', 'event_edit', 'A correction for ' || e.name, null, '/events/' || e.slug || '#fix', v_me, 'event', p_event);
  end loop;
  return 'sent';
end $$;

create or replace function horsegpt.event_edit_decide(p_edit uuid, p_take boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.event_edits%rowtype;
begin
  select * into d from horsegpt.event_edits where id = p_edit;
  if not found or not horsegpt.can_run_event(d.event_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_take then perform horsegpt.event_edit_put(p_edit, (select auth.uid()));
  else update horsegpt.event_edits set status = 'declined', decided_by = (select auth.uid()), decided_at = now() where id = p_edit and status = 'open'; end if;
  perform horsegpt.audit_write('event_edit_decide', 'event_edit', p_edit::text, null, jsonb_build_object('taken', p_take, 'field', d.field), null);
end $$;

create or replace function horsegpt.event_edits_open(p_event uuid default null)
returns table (id uuid, event_id uuid, event_name text, event_slug text, field text, value text, note text, now_value text, votes integer, mine boolean, voted boolean, can_decide boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, d.event_id, e.name, e.slug, d.field, d.value, case when r.run or d.sent_by = (select auth.uid()) then d.note end,
         case d.field when 'report' then null when 'cancelled' then e.status else to_jsonb(e) ->> d.field end,
         (select count(*)::int from horsegpt.event_edit_votes v where v.edit_id = d.id), d.sent_by = (select auth.uid()),
         exists (select 1 from horsegpt.event_edit_votes v where v.edit_id = d.id and v.user_id = (select auth.uid())), r.run, d.created_at
    from horsegpt.event_edits d join horsegpt.events e on e.id = d.event_id cross join lateral (select horsegpt.can_run_event(d.event_id) run) r
   where d.status = 'open' and (p_event is null and (select horsegpt.is_admin()) or d.event_id = p_event)
     and (r.run or (d.field <> 'report' and horsegpt.can_view_event(d.event_id)))
   order by d.created_at limit 200;
$$;

-- ---------- Arenas ----------
create or replace function horsegpt.event_venue_entries(p_venue uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select ((select count(*) from horsegpt.entries n join horsegpt.events e on e.id = n.event_id
            where e.venue_id = p_venue and n.entrant_id = (select auth.uid()) and n.status not in ('cancelled', 'scratched') and e.starts_on <= current_date)
        + (select count(*) from horsegpt.outside_entries o join horsegpt.events e on e.id = o.event_id
            where e.venue_id = p_venue and o.user_id = (select auth.uid()) and o.status in ('entered', 'paid') and e.starts_on <= current_date))::int;
$$;

create or replace function horsegpt.event_venue_review_save(p_venue uuid, p_stars integer, p_ground integer, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('event_reviews') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.event_venues v where v.id = p_venue) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if horsegpt.event_venue_entries(p_venue) < horsegpt.setting_int('event_reviews_min_entries') then raise exception 'HG_NOT_ENTERED' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_venue_reviews r where r.user_id = v_me and r.venue_id <> p_venue and r.updated_at > now() - interval '1 day') >= horsegpt.setting_int('event_reviews_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('event_reviews_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.event_venue_reviews (venue_id, user_id, stars, ground, body) values (p_venue, v_me, p_stars, p_ground, nullif(btrim(coalesce(p_body, '')), ''))
  on conflict (venue_id, user_id) do update set stars = excluded.stars, ground = excluded.ground, body = excluded.body, updated_at = now();
end $$;

create or replace function horsegpt.event_venue_review_drop(p_review uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.event_venue_reviews r where r.id = p_review and r.user_id = (select auth.uid());
  if not found then
    if not horsegpt.is_admin() then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    update horsegpt.event_venue_reviews set hidden_at = now() where id = p_review;
    perform horsegpt.audit_write('event_review_hide', 'event_venue_review', p_review::text, null, null, null);
  end if;
end $$;

create or replace function horsegpt.event_venue_reviews_list(p_venue uuid)
returns table (id uuid, name text, mine boolean, stars smallint, ground smallint, body text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, horsegpt.display_name(r.user_id), r.user_id = (select auth.uid()), r.stars, r.ground, r.body, r.updated_at
    from horsegpt.event_venue_reviews r
   where r.venue_id = p_venue and r.hidden_at is null and (select horsegpt.is_member()) and not horsegpt.blocked_either(r.user_id)
   order by r.user_id = (select auth.uid()) desc, r.updated_at desc limit 100;
$$;

-- ---------- Who is going, and invites ----------
-- People I follow who said going or maybe, or who are entered. Someone can keep their name off; under 18 only when staff turned that on, or to their linked parent.
create or replace function horsegpt.event_friends(p_events uuid[] default null)
returns table (event_id uuid, user_id uuid, name text, handle text, how text)
language sql stable security definer set search_path = '' as $$
  with me as materialized (select (select auth.uid()) uid, horsegpt.flag_on('event_going_names') names, horsegpt.flag_on('event_minors_going') minors),
  mine as materialized (select f.target_id uid from horsegpt.follows f, me where f.follower = me.uid and f.target_kind = 'member'
    union select horsegpt.user_of_link(g.minor_link) from horsegpt_lockbox.guardian_links g, me where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null),
  said as (
    select g.event_id, g.user_id, g.status how, g.show_name from horsegpt.event_rsvps g join mine on mine.uid = g.user_id where p_events is null or g.event_id = any (p_events)
    union all
    select n.event_id, n.entrant_id, 'entered', true from horsegpt.entries n join mine on mine.uid = n.entrant_id
     where n.status not in ('scratched', 'cancelled') and (p_events is null or n.event_id = any (p_events)))
  select distinct on (s.event_id, s.user_id) s.event_id, s.user_id, horsegpt.display_name(s.user_id), a.public_handle, s.how
    from said s join horsegpt.accounts a on a.user_id = s.user_id and a.status = 'active' join horsegpt.events e on e.id = s.event_id cross join me
   where me.uid is not null and horsegpt.is_member() and me.names and s.how <> 'not_going' and e.status <> 'draft' and e.hidden_at is null and coalesce(e.ends_on, e.starts_on) >= current_date
     and not horsegpt.blocked_either(s.user_id)
     and not exists (select 1 from horsegpt.event_rsvps g where g.event_id = s.event_id and g.user_id = s.user_id and not g.show_name)
     and (me.minors or not horsegpt.is_minor_account(s.user_id) or horsegpt.is_linked_parent(me.uid, s.user_id))
   order by s.event_id, s.user_id, case s.how when 'entered' then 1 when 'going' then 2 else 3 end;
$$;

create or replace function horsegpt.event_going_count(p_event uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from (
    select g.user_id from horsegpt.event_rsvps g where g.event_id = p_event and g.status = 'going' and horsegpt.can_view_event(p_event)
    union select n.entrant_id from horsegpt.entries n where n.event_id = p_event and n.entrant_id is not null and n.status not in ('scratched', 'cancelled') and horsegpt.can_view_event(p_event)) x;
$$;

-- People I follow or who follow me, to pick from. Blocks take a name out.
create or replace function horsegpt.event_people(p_event uuid)
returns table (user_id uuid, name text, invited boolean, going boolean)
language sql stable security definer set search_path = '' as $$
  select x.uid, horsegpt.display_name(x.uid), exists (select 1 from horsegpt.event_invites i where i.event_id = p_event and i.from_user = (select auth.uid()) and i.to_user = x.uid),
         exists (select 1 from horsegpt.event_friends(array[p_event]) f where f.user_id = x.uid)
    from (select f.target_id uid from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'member'
          union select f.follower from horsegpt.follows f where f.target_kind = 'member' and f.target_id = (select auth.uid())) x
   where horsegpt.is_member() and x.uid <> (select auth.uid()) and horsegpt.account_active(x.uid) and not horsegpt.blocked_either(x.uid)
   order by 2 limit 300;
$$;

create or replace function horsegpt.event_invite(p_event uuid, p_to uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n integer := 0; r record; e record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.name, x.slug into e from horsegpt.events x where x.id = p_event and x.status <> 'draft' and x.hidden_at is null;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('event_invites:' || v_me::text, 0));
  for r in select p.user_id from horsegpt.event_people(p_event) p where p.user_id = any (p_to) and not p.invited loop
    if (select count(*) from horsegpt.event_invites i where i.from_user = v_me and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('event_invites_per_day') then
      raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('event_invites_per_day') using errcode = '54000';
    end if;
    insert into horsegpt.event_invites (event_id, from_user, to_user) values (p_event, v_me, r.user_id) on conflict do nothing;
    perform horsegpt.notify(r.user_id, 'invites', 'event_invite', horsegpt.display_name(v_me) || ' asked you along to ' || e.name, null, '/events/' || e.slug, v_me, 'event', p_event);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ---------- Entries made somewhere else ----------
create or replace function horsegpt.outside_entry_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_animal uuid := nullif(p ->> 'animal_id', '')::uuid; v_event uuid := nullif(p ->> 'event_id', '')::uuid; e record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_animal is not null and not horsegpt.can_enter_animal(v_animal) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_event is not null then
    if not horsegpt.can_view_event(v_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    select x.name, x.starts_on, concat_ws(', ', x.venue, x.city, x.state) place into e from horsegpt.events x where x.id = v_event;
  else select p ->> 'event_name' as name, (p ->> 'starts_on')::date starts_on, p ->> 'place' place into e; end if;
  if p_id is null then
    if (select count(*) from horsegpt.outside_entries o where o.user_id = v_me and o.created_at > now() - interval '1 day') >= horsegpt.setting_int('outside_entries_per_day') then
      raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('outside_entries_per_day') using errcode = '54000';
    end if;
    insert into horsegpt.outside_entries (user_id, event_id, event_name, starts_on, place) values (v_me, v_event, btrim(e.name), e.starts_on, left(nullif(btrim(e.place), ''), 160)) returning id into v_id;
  else
    update horsegpt.outside_entries o set event_name = coalesce(btrim(e.name), o.event_name), starts_on = coalesce(e.starts_on, o.starts_on), place = coalesce(left(nullif(btrim(e.place), ''), 160), o.place)
     where o.id = p_id and o.user_id = v_me returning o.id into v_id;
    if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  update horsegpt.outside_entries o set class_name = nullif(btrim(p ->> 'class_name'), ''), animal_id = v_animal, horse_name = nullif(btrim(p ->> 'horse_name'), ''),
      rider_name = nullif(btrim(p ->> 'rider_name'), ''), fee_cents = (p ->> 'fee_cents')::int, status = coalesce(nullif(p ->> 'status', ''), 'entered'), run_at = nullif(p ->> 'run_at', '')::timestamptz,
      draw_position = nullif(p ->> 'draw_position', '')::int, confirmation = nullif(btrim(p ->> 'confirmation'), ''), note = nullif(btrim(p ->> 'note'), ''), updated_at = now()
   where o.id = v_id;
  return v_id;
end $$;

create or replace function horsegpt.outside_entry_drop(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.outside_entries o where o.id = p_id and o.user_id = (select auth.uid());
$$;

-- A linked parent sees what their child does with events.
create or replace function horsegpt.guardian_teen_events(p_teen uuid)
returns table (kind text, at timestamptz, event_name text, event_slug text, detail text)
language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.guardian_teen_link(p_teen) is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), horsegpt.guardian_teen_link(p_teen), 'activity');
  return query
    select x.kind, x.at, coalesce(e.name, x.name), e.slug, x.detail from (
      select 'entered' kind, n.created_at at, n.event_id, null::text name, coalesce(c.name, '') || coalesce(' · ' || n.horse_name, '') || ' · ' || n.status detail
        from horsegpt.entries n left join horsegpt.classes c on c.id = n.class_id where n.entrant_id = p_teen
      union all select 'said_' || g.status, g.created_at, g.event_id, null, null from horsegpt.event_rsvps g where g.user_id = p_teen
      union all select 'asked', q.created_at, q.event_id, null, q.body || coalesce(' / ' || q.answer, '') from horsegpt.event_questions q where q.asked_by = p_teen
      union all select 'invited_by', i.created_at, i.event_id, null, horsegpt.safe_name(i.from_user) from horsegpt.event_invites i where i.to_user = p_teen
      union all select 'invited', i.created_at, i.event_id, null, horsegpt.safe_name(i.to_user) from horsegpt.event_invites i where i.from_user = p_teen
      union all select 'wrote_down', o.created_at, o.event_id, o.event_name, o.class_name from horsegpt.outside_entries o where o.user_id = p_teen) x
      left join horsegpt.events e on e.id = x.event_id
     order by x.at desc limit 200;
end $$;

revoke all on function horsegpt.event_has_office(uuid), horsegpt.event_question_ask(uuid, text), horsegpt.event_question_answer(uuid, text), horsegpt.event_question_drop(uuid), horsegpt.event_questions_list(uuid),
  horsegpt.event_edit_put(uuid, uuid), horsegpt.event_edit_agree(uuid), horsegpt.event_edit_send(uuid, text, text, text), horsegpt.event_edit_decide(uuid, boolean), horsegpt.event_edits_open(uuid),
  horsegpt.event_venue_entries(uuid), horsegpt.event_venue_review_save(uuid, integer, integer, text), horsegpt.event_venue_review_drop(uuid), horsegpt.event_venue_reviews_list(uuid),
  horsegpt.event_friends(uuid[]), horsegpt.event_going_count(uuid), horsegpt.event_people(uuid), horsegpt.event_invite(uuid, uuid[]),
  horsegpt.outside_entry_save(uuid, jsonb), horsegpt.outside_entry_drop(uuid), horsegpt.guardian_teen_events(uuid) from public, anon, authenticated;
grant execute on function horsegpt.event_has_office(uuid), horsegpt.event_question_ask(uuid, text), horsegpt.event_question_answer(uuid, text), horsegpt.event_question_drop(uuid), horsegpt.event_questions_list(uuid),
  horsegpt.event_edit_agree(uuid), horsegpt.event_edit_send(uuid, text, text, text), horsegpt.event_edit_decide(uuid, boolean), horsegpt.event_edits_open(uuid),
  horsegpt.event_venue_entries(uuid), horsegpt.event_venue_review_save(uuid, integer, integer, text), horsegpt.event_venue_review_drop(uuid), horsegpt.event_venue_reviews_list(uuid),
  horsegpt.event_friends(uuid[]), horsegpt.event_going_count(uuid), horsegpt.event_people(uuid), horsegpt.event_invite(uuid, uuid[]),
  horsegpt.outside_entry_save(uuid, jsonb), horsegpt.outside_entry_drop(uuid), horsegpt.guardian_teen_events(uuid) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('event_questions', 'id', '{id}', 'event_show', 'event_question', null, null, 'asked_by', 'belongs_to', true, true, 'A question about an event, made a node when first looked up'),
  ('event_edits', 'id', '{id}', 'event_show', 'event_edit', null, null, 'sent_by', 'belongs_to', true, true, 'A correction to an event, made a node when first looked up'),
  ('event_edit_votes', 'id', '{id}', 'event_show', 'event_edit_vote', null, null, 'user_id', 'belongs_to', true, true, 'A member agreeing with a correction, made a node when first looked up'),
  ('event_venue_reviews', 'id', '{id}', 'event_show', 'event_venue_review', null, null, 'user_id', 'belongs_to', true, true, 'A review of an arena, made a node when first looked up'),
  ('event_invites', 'id', '{id}', 'event_show', 'event_invite', null, null, 'from_user', 'belongs_to', true, true, 'An invite to an event, made a node when first looked up'),
  ('outside_entries', 'id', '{id}', 'entry_run_result', 'outside_entry', null, null, 'user_id', 'belongs_to', true, true, 'An entry made somewhere else, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_questions_node after delete on horsegpt.event_questions for each row execute function core.sync_node_trigger();
create trigger event_edits_node after delete on horsegpt.event_edits for each row execute function core.sync_node_trigger();
create trigger event_edit_votes_node after delete on horsegpt.event_edit_votes for each row execute function core.sync_node_trigger();
create trigger event_venue_reviews_node after delete on horsegpt.event_venue_reviews for each row execute function core.sync_node_trigger();
create trigger event_invites_node after delete on horsegpt.event_invites for each row execute function core.sync_node_trigger();
create trigger outside_entries_node after delete on horsegpt.outside_entries for each row execute function core.sync_node_trigger();
