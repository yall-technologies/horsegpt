-- Entering: a class can have a limit with a waiting list behind it, an age range, and rules the rider agrees to; several entries go in at once; a team partner says yes first.
-- Additive. Undo: supabase/undo/UNDO_20261225180300_horsegpt_events_entering.sql

alter table horsegpt.classes
  add column if not exists entry_limit integer check (entry_limit between 1 and 5000),
  add column if not exists min_age integer check (min_age between 0 and 120),
  add column if not exists max_age integer check (max_age between 0 and 120),
  add column if not exists needs_membership text check (char_length(needs_membership) <= 120);
alter table horsegpt.events add column if not exists entry_terms text check (char_length(entry_terms) <= 4000);
alter table horsegpt.entries add column if not exists terms_agreed_at timestamptz;
grant insert (entry_terms), update (entry_terms) on horsegpt.events to authenticated;
grant insert (terms_agreed_at) on horsegpt.entries to authenticated;

create table if not exists horsegpt.event_waitlist (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  horse_name text check (char_length(horse_name) <= 120),
  rider_name text check (char_length(rider_name) <= 120),
  status text not null default 'waiting' check (status in ('waiting', 'offered', 'taken', 'left', 'missed')),
  offered_until timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create unique index if not exists event_waitlist_once_idx on horsegpt.event_waitlist (class_id, user_id, coalesce(animal_id::text, lower(horse_name), '')) where status in ('waiting', 'offered');
create index if not exists event_waitlist_line_idx on horsegpt.event_waitlist (class_id, created_at) where status in ('waiting', 'offered');
create index if not exists event_waitlist_user_idx on horsegpt.event_waitlist (user_id, created_at desc);
create index if not exists event_waitlist_animal_idx on horsegpt.event_waitlist (animal_id) where animal_id is not null;
alter table horsegpt.event_waitlist enable row level security;
alter table horsegpt.event_waitlist force row level security;
create policy event_waitlist_read on horsegpt.event_waitlist for select to authenticated using (user_id = (select auth.uid()) or horsegpt.can_staff_event(event_id));
comment on table horsegpt.event_waitlist is 'Who waits for a spot in a full class, first come first served, and who has an open offer.';

create table if not exists horsegpt.event_partners (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references horsegpt.entries (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  team_role text check (team_role in ('header', 'heeler')),
  status text not null default 'asked' check (status in ('asked', 'yes', 'no', 'taken_back')),
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists event_partners_once_idx on horsegpt.event_partners (entry_id) where status in ('asked', 'yes');
create index if not exists event_partners_to_idx on horsegpt.event_partners (to_user, created_at desc);
create index if not exists event_partners_from_idx on horsegpt.event_partners (from_user, created_at desc);
alter table horsegpt.event_partners enable row level security;
alter table horsegpt.event_partners force row level security;
create policy event_partners_read on horsegpt.event_partners for select to authenticated using ((select auth.uid()) in (from_user, to_user) or horsegpt.can_staff_event(event_id));
comment on table horsegpt.event_partners is 'A team partner asked to ride along on an entry. They count only after they say yes.';

revoke all on horsegpt.event_waitlist, horsegpt.event_partners from public, anon, authenticated;
grant select on horsegpt.event_waitlist, horsegpt.event_partners to authenticated;
grant select, insert, update, delete on horsegpt.event_waitlist, horsegpt.event_partners to service_role;

-- Open spots, with spots on offer counted as taken. No limit: null.
create or replace function horsegpt.class_spots_left(p_class uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select case when c.entry_limit is null then null else c.entry_limit
      - (select count(*)::int from horsegpt.entries n where n.class_id = c.id and n.status not in ('scratched', 'cancelled'))
      - (select count(*)::int from horsegpt.event_waitlist w where w.class_id = c.id and w.status = 'offered' and w.offered_until > now()) end
    from horsegpt.classes c where c.id = p_class;
$$;

CREATE OR REPLACE FUNCTION horsegpt.guard_entries()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare c horsegpt.classes%rowtype; e horsegpt.events%rowtype; v_runner boolean; v_n int;
begin
  select * into c from horsegpt.classes where id = new.class_id;
  select * into e from horsegpt.events where id = new.event_id;
  if c.event_id is distinct from new.event_id then
    raise exception 'HG_BAD_CLASS: that class is not in this event' using errcode = '22023';
  end if;
  v_runner := horsegpt.can_staff_event(new.event_id) or (tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.event_intake', true), 'off') = 'on');
  if tg_op = 'INSERT' then
    if not v_runner then
      if e.status not in ('published', 'live') or c.status <> 'open'
         or (e.entries_open_at is not null and now() < e.entries_open_at)
         or (e.entries_close_at is not null and now() > e.entries_close_at) then
        raise exception 'HG_ENTRIES_CLOSED: entries are not open for this class' using errcode = '22023';
      end if;
      if e.entry_terms is not null and new.terms_agreed_at is null then
        raise exception 'HG_AGREE: agree to the entry rules on the event''s page first' using errcode = '22023';
      end if;
      if new.terms_agreed_at is not null then new.terms_agreed_at := now(); end if;
      if c.entry_limit is not null then
        -- one entry at a time per class, so two people can't take the last spot
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('class_spots:' || new.class_id::text, 0));
        update horsegpt.event_waitlist w set status = 'taken', updated_at = now()
         where w.id = (select x.id from horsegpt.event_waitlist x where x.class_id = new.class_id and x.user_id = new.entrant_id and x.status = 'offered' and x.offered_until > now()
                       order by (x.animal_id is not distinct from new.animal_id) desc, x.created_at limit 1);
        if not found and horsegpt.class_spots_left(new.class_id) <= 0 then
          raise exception 'HG_CLASS_FULL: this class is full' using errcode = '22023';
        end if;
      end if;
      new.status := 'pending';
      new.back_number := null; new.draw_position := null; new.ride_at := null; new.drag_before := false;
      new.checked_in_at := null; new.scratched_at := null;
    end if;
    new.fee_cents := c.entry_fee_cents;
    if c.max_horses_per_rider is not null then
      select count(*) into v_n from horsegpt.entries x
      where x.class_id = new.class_id and x.status not in ('scratched', 'cancelled')
        and coalesce(x.rider_profile_id::text, nullif(lower(btrim(x.rider_name)), ''), x.entrant_id::text) = coalesce(new.rider_profile_id::text, nullif(lower(btrim(new.rider_name)), ''), new.entrant_id::text);
      if v_n >= c.max_horses_per_rider then
        raise exception 'HG_MAX_HORSES: % horses per rider in this class', c.max_horses_per_rider using errcode = '22023';
      end if;
    end if;
  else
    if new.event_id is distinct from old.event_id or new.class_id is distinct from old.class_id
       or (new.entrant_id is distinct from old.entrant_id
           and coalesce(current_setting('horsegpt.event_intake', true), 'off') <> 'on' -- handing an entry over goes through entry_requests
           and not (new.entrant_id is null and not exists (select 1 from auth.users u where u.id = old.entrant_id))) or new.fee_cents is distinct from old.fee_cents then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if not v_runner then
      if new.back_number is distinct from old.back_number or new.draw_position is distinct from old.draw_position
         or new.ride_at is distinct from old.ride_at or new.drag_before is distinct from old.drag_before
         or new.checked_in_at is distinct from old.checked_in_at
         or (new.status is distinct from old.status and not (new.status in ('scratched', 'cancelled')
             and old.status in ('pending', 'entered', 'paid'))) then
        raise exception 'HG_OFFICE_ONLY: only the show office can change that' using errcode = '42501';
      end if;
    end if;
    if new.status = 'scratched' and old.status <> 'scratched' then new.scratched_at := now(); end if;
    if new.status = 'checked_in' and old.status <> 'checked_in' then new.checked_in_at := now(); end if;
  end if;
  if new.partner_entry_id is not null and not exists (
      select 1 from horsegpt.entries p where p.id = new.partner_entry_id and p.class_id = new.class_id and p.id <> new.id) then
    raise exception 'HG_BAD_PARTNER: the partner must be entered in the same class' using errcode = '22023';
  end if;
  return new;
end $$;

-- Open spots go to the first in line. Offers nobody took in time pass on.
create or replace function horsegpt.class_offer_next(p_class uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; w record; e record;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('class_spots:' || p_class::text, 0));
  update horsegpt.event_waitlist x set status = 'missed', updated_at = now() where x.class_id = p_class and x.status = 'offered' and x.offered_until <= now();
  select v.name, v.slug, c.name class_name into e from horsegpt.classes c join horsegpt.events v on v.id = c.event_id
   where c.id = p_class and c.status = 'open' and v.status in ('published', 'live') and (v.entries_close_at is null or v.entries_close_at > now());
  if not found then return 0; end if;
  while coalesce(horsegpt.class_spots_left(p_class), 0) > 0 loop
    select * into w from horsegpt.event_waitlist x where x.class_id = p_class and x.status = 'waiting' order by x.created_at, x.id limit 1 for update skip locked;
    exit when not found;
    update horsegpt.event_waitlist set status = 'offered', offered_until = now() + make_interval(hours => horsegpt.setting_int('event_waitlist_hours')), updated_at = now() where id = w.id;
    perform horsegpt.notify(w.user_id, 'reminders', 'event_spot_open', 'A spot opened in ' || e.class_name, e.name || '. Take it within ' || horsegpt.setting_int('event_waitlist_hours') || ' hours or it goes to the next in line.',
      '/events/' || e.slug || '#enter', null, 'event', w.event_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function horsegpt.entry_gave_up_spot()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status not in ('scratched', 'cancelled') and exists (select 1 from horsegpt.event_waitlist w where w.class_id = old.class_id and w.status = 'waiting') then perform horsegpt.class_offer_next(old.class_id); end if;
  elsif new.status in ('scratched', 'cancelled') and old.status not in ('scratched', 'cancelled') then
    if exists (select 1 from horsegpt.event_waitlist w where w.class_id = new.class_id and w.status = 'waiting') then perform horsegpt.class_offer_next(new.class_id); end if;
    update horsegpt.event_partners p set status = 'taken_back', answered_at = now() where p.entry_id = new.id and p.status = 'asked';
  end if;
  return null;
end $$;
create trigger entries_spot_open after update of status or delete on horsegpt.entries for each row execute function horsegpt.entry_gave_up_spot();

-- The office raises a limit: the line moves.
create or replace function horsegpt.class_limit_raised()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.entry_limit is distinct from old.entry_limit or new.status is distinct from old.status then perform horsegpt.class_offer_next(new.id); end if;
  return null;
end $$;
create trigger classes_limit_raised after update of entry_limit, status on horsegpt.classes for each row execute function horsegpt.class_limit_raised();

create or replace function horsegpt.waitlist_join(p_class uuid, p_animal uuid, p_horse text, p_rider text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c record; v_id uuid; v_at timestamptz;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('event_waitlist') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  select x.*, e.entries_close_at, e.entries_open_at, e.status event_status into c from horsegpt.classes x join horsegpt.events e on e.id = x.event_id where x.id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if c.status <> 'open' or c.event_status not in ('published', 'live') or c.entries_close_at < now() or c.entries_open_at > now() then raise exception 'HG_ENTRIES_CLOSED' using errcode = '22023'; end if;
  if p_animal is not null and not horsegpt.can_enter_animal(p_animal) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_animal is null and nullif(btrim(coalesce(p_horse, '')), '') is null then raise exception 'HG_NO_HORSE' using errcode = '22023'; end if;
  if coalesce(horsegpt.class_spots_left(p_class), 1) > 0 then raise exception 'HG_NOT_FULL: there is room, enter it' using errcode = '22023'; end if;
  insert into horsegpt.event_waitlist (event_id, class_id, user_id, animal_id, horse_name, rider_name)
  values (c.event_id, p_class, v_me, p_animal, left(coalesce(nullif(btrim(p_horse), ''), (select a.name from horsegpt.animals a where a.id = p_animal)), 120), left(nullif(btrim(p_rider), ''), 120))
  on conflict (class_id, user_id, (coalesce(animal_id::text, lower(horse_name), ''))) where status in ('waiting', 'offered') do update set rider_name = excluded.rider_name
  returning id, created_at into v_id, v_at;
  return (select count(*)::int from horsegpt.event_waitlist w where w.class_id = p_class and w.status = 'waiting' and (w.created_at, w.id) <= (v_at, v_id));
end $$;

create or replace function horsegpt.waitlist_leave(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_class uuid; v_was text;
begin
  select w.class_id, w.status into v_class, v_was from horsegpt.event_waitlist w where w.id = p_id and w.user_id = (select auth.uid()) and w.status in ('waiting', 'offered') for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.event_waitlist set status = 'left', updated_at = now() where id = p_id;
  if v_was = 'offered' then perform horsegpt.class_offer_next(v_class); end if;
end $$;

-- How full each class is, and where I stand in line.
create or replace function horsegpt.event_spots(p_event uuid)
returns table (class_id uuid, entry_limit integer, spots_left integer, waiting integer, my_wait_id uuid, my_place integer, my_offer_until timestamptz, my_animal uuid, my_horse text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.entry_limit, horsegpt.class_spots_left(c.id),
         (select count(*)::int from horsegpt.event_waitlist w where w.class_id = c.id and w.status = 'waiting'), m.id,
         case when m.status = 'waiting' then (select count(*)::int from horsegpt.event_waitlist w where w.class_id = c.id and w.status = 'waiting' and (w.created_at, w.id) <= (m.created_at, m.id)) end,
         case when m.status = 'offered' and m.offered_until > now() then m.offered_until end, m.animal_id, m.horse_name
    from horsegpt.classes c
    left join lateral (select w.* from horsegpt.event_waitlist w where w.class_id = c.id and w.user_id = (select auth.uid()) and (w.status = 'waiting' or (w.status = 'offered' and w.offered_until > now()))
                       order by w.status = 'offered' desc, w.created_at limit 1) m on true
   where c.event_id = p_event and c.entry_limit is not null and c.revoked_at is null and horsegpt.can_view_event(p_event);
$$;

create or replace function horsegpt.event_enter_max()
returns integer language sql stable security definer set search_path = '' as $$ select horsegpt.setting_int('event_enter_many_max'); $$;

-- Several entries in one go: all of them, or none with the reason. Runs as the member, so every entry rule holds for each line.
create or replace function horsegpt.entries_send(p_event uuid, p_lines jsonb, p_agreed boolean default false)
returns uuid[] language plpgsql security invoker set search_path = '' as $$
declare v_ids uuid[] := '{}'; v_id uuid; l record;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  if jsonb_array_length(p_lines) > horsegpt.event_enter_max() then raise exception 'HG_TOO_MANY: % at once', horsegpt.event_enter_max() using errcode = '22023'; end if;
  for l in select x.* from jsonb_to_recordset(p_lines) x(class_id uuid, animal_id uuid, horse_name text, rider_name text, start_pref text, team_role text, notes text) loop
    if exists (select 1 from horsegpt.entries n where n.class_id = l.class_id and n.entrant_id = (select auth.uid()) and n.status not in ('scratched', 'cancelled')
               and (n.animal_id = l.animal_id or (l.animal_id is null and lower(n.horse_name) = lower(btrim(l.horse_name)))) and lower(coalesce(n.rider_name, '')) = lower(coalesce(btrim(l.rider_name), ''))) then
      raise exception 'HG_ALREADY_IN: % is already in that class', coalesce(l.horse_name, 'that horse') using errcode = '22023';
    end if;
    insert into horsegpt.entries (event_id, class_id, animal_id, horse_name, rider_name, start_pref, team_role, notes, terms_agreed_at)
    values (p_event, l.class_id, l.animal_id, left(nullif(btrim(l.horse_name), ''), 120), left(nullif(btrim(l.rider_name), ''), 120),
            case when l.start_pref in ('early', 'middle', 'late') then l.start_pref else 'none' end, case when l.team_role in ('header', 'heeler') then l.team_role end,
            left(nullif(btrim(l.notes), ''), 500), case when p_agreed then now() end)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end $$;

-- ---------- Team partners ----------
create or replace function horsegpt.partner_ask(p_entry uuid, p_to uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); n record;
begin
  select x.id, x.event_id, x.partner_entry_id, x.team_role, x.status, c.name class_name, c.team_event, e.name, e.slug into n
    from horsegpt.entries x join horsegpt.classes c on c.id = x.class_id join horsegpt.events e on e.id = x.event_id where x.id = p_entry and x.entrant_id = v_me;
  if not found or n.status in ('scratched', 'cancelled') or not n.team_event then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if n.partner_entry_id is not null then raise exception 'HG_HAS_PARTNER' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.event_people(n.event_id) p where p.user_id = p_to) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.event_partners p set status = 'taken_back', answered_at = now() where p.entry_id = p_entry and p.status = 'asked';
  insert into horsegpt.event_partners (entry_id, event_id, from_user, to_user, team_role) values (p_entry, n.event_id, v_me, p_to, case n.team_role when 'header' then 'heeler' when 'heeler' then 'header' end);
  perform horsegpt.notify(p_to, 'invites', 'event_partner', horsegpt.display_name(v_me) || ' asked you to be their partner', n.class_name || ' at ' || n.name, '/events/' || n.slug || '#enter', v_me, 'event', n.event_id);
end $$;

create or replace function horsegpt.partner_answer(p_id uuid, p_yes boolean, p_animal uuid default null, p_horse text default null, p_rider text default null, p_agreed boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); a horsegpt.event_partners%rowtype; n record; v_id uuid;
begin
  select * into a from horsegpt.event_partners where id = p_id and to_user = v_me and status = 'asked' for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select x.class_id, x.status, x.partner_entry_id, c.name class_name, e.name, e.slug into n from horsegpt.entries x join horsegpt.classes c on c.id = x.class_id join horsegpt.events e on e.id = x.event_id where x.id = a.entry_id;
  if p_yes then
    if n.status in ('scratched', 'cancelled') or n.partner_entry_id is not null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    if p_animal is not null and not horsegpt.can_enter_animal(p_animal) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if p_animal is null and nullif(btrim(coalesce(p_horse, '')), '') is null then raise exception 'HG_NO_HORSE' using errcode = '22023'; end if;
    insert into horsegpt.entries (event_id, class_id, entrant_id, animal_id, horse_name, rider_name, team_role, partner_entry_id, terms_agreed_at)
    values (a.event_id, n.class_id, v_me, p_animal, left(nullif(btrim(p_horse), ''), 120), left(nullif(btrim(p_rider), ''), 120), a.team_role, a.entry_id, case when p_agreed then now() end) returning id into v_id;
    update horsegpt.entries set partner_entry_id = v_id where id = a.entry_id;
  end if;
  update horsegpt.event_partners set status = case when p_yes then 'yes' else 'no' end, answered_at = now() where id = p_id;
  perform horsegpt.notify(a.from_user, 'invites', 'event_partner_answer', horsegpt.display_name(v_me) || case when p_yes then ' said yes' else ' can''t' end,
    n.class_name || ' at ' || n.name, '/events/' || n.slug || '#enter', v_me, 'event', a.event_id);
  return v_id;
end $$;

create or replace function horsegpt.partner_asks(p_event uuid)
returns table (id uuid, entry_id uuid, name text, class_name text, team_role text, status text, to_me boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.entry_id, horsegpt.display_name(case when p.to_user = m.uid then p.from_user else p.to_user end), c.name, p.team_role, p.status, p.to_user = m.uid
    from (select (select auth.uid()) uid) m join horsegpt.event_partners p on m.uid in (p.from_user, p.to_user)
    join horsegpt.entries n on n.id = p.entry_id join horsegpt.classes c on c.id = n.class_id
   where p.event_id = p_event and p.status in ('asked', 'yes', 'no') and horsegpt.can_view_event(p_event) order by p.created_at desc limit 100;
$$;

revoke all on function horsegpt.class_spots_left(uuid), horsegpt.class_offer_next(uuid), horsegpt.entry_gave_up_spot(), horsegpt.class_limit_raised(), horsegpt.waitlist_join(uuid, uuid, text, text),
  horsegpt.waitlist_leave(uuid), horsegpt.event_spots(uuid), horsegpt.event_enter_max(), horsegpt.entries_send(uuid, jsonb, boolean), horsegpt.partner_ask(uuid, uuid),
  horsegpt.partner_answer(uuid, boolean, uuid, text, text, boolean), horsegpt.partner_asks(uuid) from public, anon, authenticated;
grant execute on function horsegpt.waitlist_join(uuid, uuid, text, text), horsegpt.waitlist_leave(uuid), horsegpt.event_spots(uuid), horsegpt.event_enter_max(), horsegpt.entries_send(uuid, jsonb, boolean),
  horsegpt.partner_ask(uuid, uuid), horsegpt.partner_answer(uuid, boolean, uuid, text, text, boolean), horsegpt.partner_asks(uuid) to authenticated;
grant execute on function horsegpt.class_offer_next(uuid) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('event_waitlist', 'id', '{id}', 'entry_run_result', 'event_waitlist', null, null, 'user_id', 'belongs_to', true, true, 'A place in line for a full class, made a node when first looked up'),
  ('event_partners', 'id', '{id}', 'entry_run_result', 'event_partner', null, null, 'from_user', 'belongs_to', true, true, 'A team partner asked for an entry, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_waitlist_node after delete on horsegpt.event_waitlist for each row execute function core.sync_node_trigger();
create trigger event_partners_node after delete on horsegpt.event_partners for each row execute function core.sync_node_trigger();
