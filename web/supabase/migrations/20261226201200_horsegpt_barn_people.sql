-- People at a barn: adding a member by search, codes on gates, the clock with a location circle, the shared tablet, shift swaps, and the barn TV.
-- Undo: supabase/undo/UNDO_20261226201200_horsegpt_barn_people.sql
create or replace function horsegpt.barn_switch(p_key text) returns void
language plpgsql stable security definer set search_path to '' as $$
begin
  if not exists (select 1 from horsegpt.feature_flags f where f.key = p_key and f.enabled) then
    raise exception 'HG_OFF: this is switched off right now' using errcode = '22023';
  end if;
end $$;

create or replace function horsegpt.barn_member_add(p_barn uuid, p_user uuid, p_role text, p_title text default null, p_can_edit boolean default false,
  p_can_see_health boolean default false, p_can_see_money boolean default false, p_health_areas text[] default '{}') returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_owner boolean; v_name text;
begin
  perform horsegpt.barn_switch('barn_team_search');
  if not horsegpt._barn_access(v_me, p_barn, 'manage') then
    raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can add people' using errcode = '42501';
  end if;
  v_owner := horsegpt._barn_access(v_me, p_barn, 'owner');
  if p_role is null or p_role not in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer') then raise exception 'HG_BAD_ROLE: pick a role' using errcode = '22023'; end if;
  if (p_role = 'manager' or p_can_see_money) and not v_owner then
    raise exception 'HG_OWNER_ONLY: only the barn owner can add a manager or give money access' using errcode = '42501';
  end if;
  if not (coalesce(p_health_areas, '{}') <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']::text[]) then
    raise exception 'HG_BAD_AREA: pick health, vaccines, farrier, dental or breeding' using errcode = '22023';
  end if;
  -- The same people member search shows: active, not blocked either way, and a teen only if connected already or your own child.
  -- Not somebody with a block to or from the barn's owner either, and not somebody who was on this team before: an invite link lets them say yes.
  if p_user is null or not horsegpt.account_active(p_user) or horsegpt.blocked_either(p_user)
     or exists (select 1 from horsegpt.profiles p join horsegpt.blocks b on (b.blocker, b.blocked) in ((p.owner_id, p_user), (p_user, p.owner_id)) where p.id = p_barn)
     or exists (select 1 from horsegpt.barn_members m where m.barn_id = p_barn and m.user_id = p_user and m.removed_at is not null)
     or (horsegpt.is_minor_account(p_user) and not (horsegpt.is_connected(v_me, p_user) or horsegpt.is_linked_parent(v_me, p_user))) then
    raise exception 'HG_NOT_FOUND: that member can''t be added this way. Send them an invite link' using errcode = '22023';
  end if;
  select p.name into v_name from horsegpt.profiles p where p.id = p_barn;
  if exists (select 1 from horsegpt.profiles p where p.id = p_barn and p.owner_id = p_user) then
    raise exception 'HG_OWN_BARN: they already own this barn' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.barn_members m where m.barn_id = p_barn and m.user_id = p_user and m.accepted_at is not null and m.removed_at is null) then
    raise exception 'HG_ON_TEAM: they are already on this team' using errcode = '22023';
  end if;
  insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, all_horses, horse_ids, invited_by, invited_at, accepted_at, health_areas)
  values (p_barn, p_user, p_role, p_can_see_health, p_can_see_money, p_can_edit and p_role <> 'client', true, '{}', v_me, now(), now(), coalesce(p_health_areas, '{}'))
  on conflict (barn_id, user_id) do update set can_see_health = excluded.can_see_health, role = excluded.role, can_see_money = excluded.can_see_money,
    can_edit = excluded.can_edit, all_horses = true, horse_ids = '{}', invited_by = excluded.invited_by, accepted_at = now(), removed_at = null,
    acts_for_owner = false, health_areas = excluded.health_areas
  returning id into v_id;
  if nullif(btrim(p_title), '') is not null then
    insert into horsegpt.barn_member_cards (barn_id, user_id, title_key, created_by) values (p_barn, p_user, left(btrim(p_title), 40), v_me)
    on conflict (barn_id, user_id) do update set title_key = excluded.title_key;
  end if;
  perform horsegpt.notify(p_user, 'care', 'barn_added', 'You were added to ' || v_name, 'You can leave the team at any time from Team and chores.', '/barn/team?barn=' || p_barn, v_me, 'barn', p_barn);
  return v_id;
end $$;

-- A gate or lock code. Setting one needs edit access; looking at one is for the team and is written down.
create or replace function horsegpt.barn_code_set(p_pin uuid, p_code text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_barn uuid; v_code text := nullif(btrim(coalesce(p_code, '')), '');
begin
  perform horsegpt.barn_switch('barn_codes');
  select p.barn_id into v_barn from horsegpt.barn_pins p where p.id = p_pin;
  if v_barn is null or not horsegpt.barn_can(v_barn, 'edit') then raise exception 'HG_NOT_ALLOWED: you need edit access at this barn' using errcode = '42501'; end if;
  if char_length(v_code) > 60 then raise exception 'HG_CODE: a code can hold 60 letters' using errcode = '22023'; end if;
  if v_code is null then
    delete from horsegpt.barn_pin_codes where pin_id = p_pin;
  else
    insert into horsegpt.barn_pin_codes (pin_id, barn_id, code, set_by) values (p_pin, v_barn, v_code, (select auth.uid()))
    on conflict (pin_id) do update set code = excluded.code, set_by = excluded.set_by, set_at = now();
  end if;
  update horsegpt.barn_pins set has_code = v_code is not null where id = p_pin;
end $$;
create or replace function horsegpt.barn_code_show(p_pin uuid) returns text
language plpgsql security definer set search_path to '' as $$
declare v_barn uuid; v_code text;
begin
  perform horsegpt.barn_switch('barn_codes');
  select c.barn_id, c.code into v_barn, v_code from horsegpt.barn_pin_codes c where c.pin_id = p_pin;
  if v_barn is null or not horsegpt.barn_can(v_barn, 'team') then raise exception 'HG_NOT_ALLOWED: only the barn team can see this' using errcode = '42501'; end if;
  insert into horsegpt.barn_code_looks (pin_id, barn_id, user_id) values (p_pin, v_barn, (select auth.uid()));
  return v_code;
end $$;

-- How far two spots are apart, in feet.
create or replace function horsegpt.feet_between(p_lat1 numeric, p_lng1 numeric, p_lat2 numeric, p_lng2 numeric) returns numeric
language sql immutable set search_path to '' as $$
  select round((20902231.0 * 2 * asin(sqrt(least(1, power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)))))::numeric);
$$;

-- Clock in from a phone. When the barn turned its circle on and the phone is away, or has no location, the worker says why and still gets in.
create or replace function horsegpt.barn_clock_in(p_barn uuid, p_job text default null, p_lat numeric default null, p_lng numeric default null, p_why text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.barn_rules%rowtype; v_feet numeric; v_line numeric; v_why text := nullif(left(btrim(coalesce(p_why, '')), 300), ''); v_id uuid; v_ask text; m record;
begin
  if not horsegpt.barn_can(p_barn, 'team') then raise exception 'HG_NOT_ALLOWED: only the barn team clocks in' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.time_entries t where t.barn_id = p_barn and t.user_id = v_me and t.clock_out is null) then
    raise exception 'HG_ALREADY_IN: you are already clocked in' using errcode = '22023';
  end if;
  select * into r from horsegpt.barn_rules b where b.barn_id = p_barn;
  if r.fence_on then
    v_line := coalesce(r.fence_feet, horsegpt.setting_int('barn_fence_feet'));
    if p_lat is null or p_lng is null then v_ask := 'no_location';
    else
      select min(horsegpt.feet_between(p_lat, p_lng, s.lat, s.lng)) into v_feet from horsegpt.barn_sites s where s.barn_id = p_barn and s.lat is not null and s.lng is not null;
      if v_feet is null then v_ask := null; elsif v_feet > v_line then v_ask := 'away'; end if;
    end if;
    if v_ask is not null and v_why is null then return jsonb_build_object('ask', v_ask, 'feet', v_feet); end if;
  end if;
  insert into horsegpt.time_entries (barn_id, user_id, job, away_why)
  values (p_barn, v_me, nullif(left(btrim(coalesce(p_job, '')), 80), ''), case when v_ask is not null then v_why end) returning id into v_id;
  if v_ask is not null then
    for m in select p.owner_id as who from horsegpt.profiles p where p.id = p_barn
             union select b.user_id from horsegpt.barn_members b where b.barn_id = p_barn and b.role = 'manager' and b.accepted_at is not null and b.removed_at is null loop
      perform horsegpt.notify(m.who, 'care', 'clock_away', 'Somebody clocked in away from the barn', v_why, '/barn/team?barn=' || p_barn || '&tab=hours', v_me, 'barn', p_barn);
    end loop;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

-- The shared tablet: a worker's own PIN, kept as a fingerprint, with a pause after too many wrong ones.
create or replace function horsegpt.barn_pin_mark(p_barn uuid, p_pin text) returns text
language sql immutable set search_path to '' as $$ select encode(sha256(convert_to('barn-pin:' || p_barn::text || ':' || p_pin, 'UTF8')), 'hex'); $$;
create or replace function horsegpt.barn_pin_save(p_barn uuid, p_pin text) returns text
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_mark text;
begin
  perform horsegpt.barn_switch('barn_kiosk');
  if not horsegpt.barn_can(p_barn, 'team') then raise exception 'HG_NOT_ALLOWED: only the barn team clocks in' using errcode = '42501'; end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4,8}$' then raise exception 'HG_PIN: a PIN is 4 to 8 numbers' using errcode = '22023'; end if;
  -- Every try counts, saved or not, so nobody can go through the numbers to find a teammate's. It answers instead of failing, because a failure would undo the count.
  perform pg_advisory_xact_lock(hashtextextended('barn-pin:' || p_barn::text || ':' || v_me::text, 0));
  if (select count(*) from horsegpt.barn_kiosk_misses k where k.barn_id = p_barn and k.user_id = v_me and k.at > now() - make_interval(mins => horsegpt.setting_int('barn_kiosk_pause_minutes')))
     >= horsegpt.setting_int('barn_kiosk_tries') then return 'paused'; end if;
  insert into horsegpt.barn_kiosk_misses (barn_id, user_id) values (p_barn, v_me);
  v_mark := horsegpt.barn_pin_mark(p_barn, p_pin);
  if exists (select 1 from horsegpt.barn_staff_pins s where s.barn_id = p_barn and s.pin_hash = v_mark and s.user_id <> v_me) then return 'other'; end if;
  insert into horsegpt.barn_staff_pins (barn_id, user_id, pin_hash) values (p_barn, v_me, v_mark)
  on conflict (barn_id, user_id) do update set pin_hash = excluded.pin_hash, set_at = now();
  return 'saved';
end $$;
create or replace function horsegpt.barn_pin_have(p_barn uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from horsegpt.barn_staff_pins s where s.barn_id = p_barn and s.user_id = (select auth.uid()));
$$;
create or replace function horsegpt.barn_kiosk_clock(p_barn uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_who uuid; v_open uuid; v_hours numeric; v_name text; v_pause interval := make_interval(mins => horsegpt.setting_int('barn_kiosk_pause_minutes'));
begin
  perform horsegpt.barn_switch('barn_kiosk');
  if not horsegpt.barn_can(p_barn, 'manage') then raise exception 'HG_NOT_ALLOWED: the owner or a manager signs the tablet in' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('barn-kiosk:' || p_barn::text, 0));
  if (select count(*) from horsegpt.barn_kiosk_misses k where k.barn_id = p_barn and k.user_id is null and k.at > now() - v_pause) >= horsegpt.setting_int('barn_kiosk_tries') then
    return jsonb_build_object('state', 'paused', 'minutes', horsegpt.setting_int('barn_kiosk_pause_minutes'));
  end if;
  select s.user_id into v_who from horsegpt.barn_staff_pins s
   where s.barn_id = p_barn and s.pin_hash = horsegpt.barn_pin_mark(p_barn, coalesce(p_pin, '')) and horsegpt._barn_access(s.user_id, p_barn, 'team');
  if v_who is null then
    insert into horsegpt.barn_kiosk_misses (barn_id) values (p_barn);
    return jsonb_build_object('state', 'wrong');
  end if;
  delete from horsegpt.barn_kiosk_misses where barn_id = p_barn and user_id is null;
  select a.first_name into v_name from horsegpt.accounts a where a.user_id = v_who;
  select t.id into v_open from horsegpt.time_entries t where t.barn_id = p_barn and t.user_id = v_who and t.clock_out is null;
  if v_open is null then
    insert into horsegpt.time_entries (barn_id, user_id, on_tablet) values (p_barn, v_who, true);
    return jsonb_build_object('state', 'in', 'name', v_name);
  end if;
  update horsegpt.time_entries t set clock_out = now() where t.id = v_open returning round(extract(epoch from (t.clock_out - t.clock_in)) / 3600.0, 2) into v_hours;
  return jsonb_build_object('state', 'out', 'name', v_name, 'hours', v_hours);
end $$;

-- Shift swaps: the worker asks, a teammate takes it, the owner or a manager says yes. Only a yes changes the calendar.
-- Anybody on the team can take a chore they can already see on the calendar, or a shift nobody has, without edit access. Giving a shift back goes through a swap.
create or replace function horsegpt.barn_take(p_event uuid, p_take boolean default true) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype;
begin
  select * into e from horsegpt.calendar_events c where c.id = p_event for update;
  if e.id is null or e.barn_id is null or e.kind not in ('chore', 'shift') or not horsegpt.barn_can(e.barn_id, 'team')
     or not horsegpt.event_can(e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then raise exception 'HG_NOT_FOUND: no such chore' using errcode = '42501'; end if;
  if e.kind = 'shift' and p_take and exists (select 1 from unnest(e.assignees) x where x <> v_me) then raise exception 'HG_TAKEN: somebody already took it' using errcode = '22023'; end if;
  if e.kind = 'shift' and not p_take and not horsegpt.barn_can(e.barn_id, 'edit') then raise exception 'HG_NOT_ALLOWED: ask for a swap instead' using errcode = '42501'; end if;
  update horsegpt.calendar_events set assignees = case when p_take then array_append(array_remove(assignees, v_me), v_me) else array_remove(assignees, v_me) end where id = p_event;
  return p_event;
end $$;
create or replace function horsegpt.shift_swap_ask(p_event uuid, p_occurs_at timestamptz, p_note text default null) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; v_id uuid;
begin
  select * into e from horsegpt.calendar_events c where c.id = p_event;
  if e.id is null or e.kind <> 'shift' or e.barn_id is null or not (v_me = any (e.assignees)) then raise exception 'HG_NOT_ALLOWED: you can only swap your own shift' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.shift_swaps s where s.event_id = p_event and s.occurs_at = p_occurs_at and s.from_user = v_me and s.state in ('open', 'taken')) then
    raise exception 'HG_ASKED: you already asked for this shift' using errcode = '22023';
  end if;
  insert into horsegpt.shift_swaps (barn_id, event_id, occurs_at, from_user, note, created_by)
  values (e.barn_id, p_event, p_occurs_at, v_me, nullif(left(btrim(coalesce(p_note, '')), 300), ''), v_me) returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.shift_swap_answer(p_swap uuid, p_do text) returns text
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.shift_swaps%rowtype; e horsegpt.calendar_events%rowtype; v_tail interval;
begin
  select * into s from horsegpt.shift_swaps x where x.id = p_swap for update;
  if s.id is null or not horsegpt.barn_can(s.barn_id, 'team') then raise exception 'HG_NOT_FOUND: no such swap' using errcode = '42501'; end if;
  if p_do = 'take_back' and s.from_user = v_me and s.state in ('open', 'taken') then
    update horsegpt.shift_swaps set state = 'dropped' where id = p_swap; return 'dropped';
  elsif p_do = 'take' and s.state = 'open' and s.from_user <> v_me then
    update horsegpt.shift_swaps set state = 'taken', to_user = v_me where id = p_swap;
    perform horsegpt.notify(s.from_user, 'care', 'shift_swap', 'Somebody can take your shift', 'A manager still has to say yes.', '/barn/team?barn=' || s.barn_id || '&tab=shifts', v_me, 'barn', s.barn_id);
    return 'taken';
  elsif p_do in ('approve', 'refuse') and s.state = 'taken' and horsegpt.barn_can(s.barn_id, 'manage') then
    if p_do = 'approve' then
      select * into e from horsegpt.calendar_events c where c.id = s.event_id for update;
      if e.repeat_freq = 'none' then
        update horsegpt.calendar_events set assignees = array_append(array_remove(assignees, s.from_user), s.to_user) where id = e.id and not (s.to_user = any (assignees));
      else
        -- One date of a repeating shift: that date is skipped in the series and written as its own shift.
        v_tail := e.ends_at - e.starts_at;
        perform horsegpt.calendar_complete(e.id, s.occurs_at, 'skip');
        insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, notes, starts_at, ends_at, all_day, tz, assignees, visibility, repeat_freq, repeat_interval)
        values (e.created_by, e.barn_id, e.area_code, 'shift', e.title, e.notes, s.occurs_at, s.occurs_at + v_tail, false, e.tz,
          array_append(array_remove(array_remove(e.assignees, s.from_user), s.to_user), s.to_user), 'shared', 'none', 1);
      end if;
    end if;
    update horsegpt.shift_swaps set state = case p_do when 'approve' then 'approved' else 'refused' end where id = p_swap;
    perform horsegpt.notify(s.from_user, 'care', 'shift_swap', case p_do when 'approve' then 'Your shift swap is set' else 'Your shift swap was not approved' end, null, '/barn/team?barn=' || s.barn_id || '&tab=shifts', v_me, 'barn', s.barn_id);
    perform horsegpt.notify(s.to_user, 'care', 'shift_swap', case p_do when 'approve' then 'You have the shift' else 'The shift stays with your teammate' end, null, '/barn/team?barn=' || s.barn_id || '&tab=shifts', v_me, 'barn', s.barn_id);
    return p_do;
  end if;
  raise exception 'HG_NOT_ALLOWED: that can''t be done to this swap now' using errcode = '42501';
end $$;

-- Somebody at a barn who may see every horse on it: its owner, whoever acts for the owner, or a member not held to certain horses.
create or replace function horsegpt.barn_sees_all_horses(p_user uuid, p_barn uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select horsegpt._barn_access(p_user, p_barn, 'owner') or exists (select 1 from horsegpt.barn_members m
    where m.barn_id = p_barn and m.user_id = p_user and m.accepted_at is not null and m.removed_at is null and m.all_horses);
$$;
-- A barn TV. It asks for a code, somebody on the team types the code on a phone, and from then on the TV's own secret reads the board. Nothing can be changed from it.
create or replace function horsegpt.barn_screen_mark(p_secret text) returns text
language sql immutable set search_path to '' as $$ select encode(sha256(convert_to('barn-screen:' || p_secret, 'UTF8')), 'hex'); $$;
create or replace function horsegpt.barn_screen_start(p_visitor text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare v_code text; v_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_visitor text := encode(sha256(convert_to('barn-visitor:' || coalesce(p_visitor, ''), 'UTF8')), 'hex');
begin
  perform horsegpt.barn_switch('barn_tv_pairing');
  delete from horsegpt.barn_screens where ends_at < now();
  -- One connection can't use up everybody's codes. Its mark is dropped when the TV is paired or the code runs out.
  perform pg_advisory_xact_lock(hashtextextended('barn-screen:' || v_visitor, 0));
  if (select count(*) from horsegpt.barn_screens s where s.paired_at is null and s.visitor_mark = v_visitor) >= horsegpt.setting_int('barn_screens_per_visitor') then
    raise exception 'HG_BUSY: too many TVs are waiting here. Try again in a few minutes' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.barn_screens s where s.paired_at is null) >= horsegpt.setting_int('barn_screens_waiting_max') then
    raise exception 'HG_BUSY: too many TVs are waiting. Try again in a few minutes' using errcode = '22023';
  end if;
  loop
    v_code := translate(upper(substr(encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), 1, 6)), '01B', 'XYZ');
    exit when not exists (select 1 from horsegpt.barn_screens s where s.code = v_code);
  end loop;
  insert into horsegpt.barn_screens (code, secret_hash, visitor_mark, ends_at, created_by)
  values (v_code, horsegpt.barn_screen_mark(v_secret), v_visitor, now() + make_interval(mins => horsegpt.setting_int('barn_screen_code_minutes')), null);
  return jsonb_build_object('code', v_code, 'secret', v_secret);
end $$;
create or replace function horsegpt.barn_screen_pair(p_barn uuid, p_code text, p_name text default null) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt.barn_switch('barn_tv_pairing');
  if not horsegpt.barn_can(p_barn, 'edit') then raise exception 'HG_NOT_ALLOWED: you need edit access at this barn' using errcode = '42501'; end if;
  if not horsegpt.barn_sees_all_horses((select auth.uid()), p_barn) then raise exception 'HG_NOT_ALLOWED: a barn TV shows every horse, so somebody who can see them all has to connect it' using errcode = '42501'; end if;
  update horsegpt.barn_screens set barn_id = p_barn, code = null, visitor_mark = null, name = coalesce(nullif(left(btrim(coalesce(p_name, '')), 60), ''), 'Barn TV'), paired_at = now(),
    created_by = (select auth.uid()), ends_at = now() + make_interval(days => horsegpt.setting_int('barn_screen_days'))
   where code = upper(btrim(coalesce(p_code, ''))) and paired_at is null and ends_at > now();
  if not found then raise exception 'HG_CODE: that code isn''t on a TV right now. Read it off the TV again' using errcode = '22023'; end if;
end $$;
create or replace function horsegpt.barn_screen_read(p_secret text, p_date date) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s horsegpt.barn_screens%rowtype; v_day smallint := extract(dow from p_date);
begin
  if not exists (select 1 from horsegpt.feature_flags f where f.key = 'barn_tv_pairing' and f.enabled) then return jsonb_build_object('state', 'off'); end if;
  select * into s from horsegpt.barn_screens x where x.secret_hash = horsegpt.barn_screen_mark(coalesce(p_secret, '')) and x.ends_at > now();
  if s.id is null then return jsonb_build_object('state', 'gone'); end if;
  if s.barn_id is null then return jsonb_build_object('state', 'waiting', 'code', s.code); end if;
  -- The person who paired it must still be allowed to: removing them from the team, holding them to certain horses, or taking the TV off the list stops the screen.
  if not horsegpt._barn_access(s.created_by, s.barn_id, 'edit') or not horsegpt.barn_sees_all_horses(s.created_by, s.barn_id) then return jsonb_build_object('state', 'gone'); end if;
  if s.seen_at is null or s.seen_at < now() - interval '10 minutes' then update horsegpt.barn_screens set seen_at = now() where id = s.id; end if;
  return jsonb_build_object('state', 'on', 'barn', (select p.name from horsegpt.profiles p where p.id = s.barn_id),
    'feed', coalesce((select jsonb_agg(jsonb_build_object('horse', coalesce(a.barn_name, a.name), 'place', (select bp.name from horsegpt.place_assignments pa join horsegpt.barn_places bp on bp.id = pa.place_id
          where pa.animal_id = a.id and pa.barn_id = s.barn_id and pa.starts_on <= p_date and (pa.ends_on is null or pa.ends_on >= p_date) order by pa.starts_on desc limit 1),
        'time', fp.feeding_time, 'fed', exists (select 1 from horsegpt.feed_ticks t where t.plan_id = fp.id and t.on_date = p_date),
        'items', (select coalesce(jsonb_agg(jsonb_build_object('product', i.product, 'amount', i.amount, 'to', i.amount_to, 'unit', i.unit, 'soaked', i.soaked, 'step', i.mix_step) order by i.mix_step nulls last, i.created_at), '[]')
                  from horsegpt.feed_items i where i.plan_id = fp.id and (i.starts_on is null or i.starts_on <= p_date) and (i.stops_on is null or i.stops_on >= p_date)))
        order by coalesce(a.barn_name, a.name))
      from horsegpt.animals a join horsegpt.feed_plans fp on fp.animal_id = a.id where horsegpt.animal_in_barn(a.id, s.barn_id)
        and horsegpt.horse_field_audience(a.id, 'feed') is distinct from 'owner'), '[]'), -- an owner who keeps the feed plan to themselves keeps it off the TV too
    'turnout', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'place', (select bp.name from horsegpt.barn_places bp where bp.id = g.place_id), 'out', to_char(g.out_at, 'HH24:MI'), 'in', to_char(g.in_at, 'HH24:MI'),
        'horses', (select coalesce(jsonb_agg(coalesce(a.barn_name, a.name) order by coalesce(a.barn_name, a.name)), '[]') from horsegpt.animals a where a.id = any (g.animal_ids)),
        'is_out', t.out_at is not null and t.in_at is null, 'is_in', t.in_at is not null, 'kept_in', t.kept_in) order by g.out_at nulls last, g.name)
      from horsegpt.turnout_groups g left join horsegpt.turnout_ticks t on t.group_id = g.id and t.on_date = p_date where g.barn_id = s.barn_id and v_day = any (g.days)), '[]'),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('horse', coalesce(a.barn_name, a.name), 'note', c.board_note) order by coalesce(a.barn_name, a.name))
      from horsegpt.barn_horse_cards c join horsegpt.animals a on a.id = c.animal_id where c.barn_id = s.barn_id and c.board_note is not null and horsegpt.animal_in_barn(a.id, s.barn_id)), '[]'));
end $$;

-- Who is on the team that is a kid helper with fun points: a parent sees only their own children, the team sees all.
create or replace function horsegpt.barn_kid_scores(p_barn uuid) returns table (user_id uuid, first_name text, points bigint, done bigint, last_on date, days date[])
language plpgsql stable security definer set search_path to '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_team boolean := horsegpt.barn_can(p_barn, 'team');
begin
  perform horsegpt.barn_switch('barn_kid_chores');
  return query
  select r.user_id, a.first_name, sum(r.points), count(*), max(r.occurs_at)::date, array_agg(distinct r.occurs_at::date order by r.occurs_at::date desc)
    from horsegpt.chore_reports r join horsegpt.chore_details d on d.event_id = r.event_id and d.for_kids join horsegpt.accounts a on a.user_id = r.user_id
   where r.barn_id = p_barn and r.state = 'done' and (v_team or r.user_id = v_me or horsegpt.is_linked_parent(v_me, r.user_id))
   group by r.user_id, a.first_name order by sum(r.points) desc, a.first_name;
end $$;

revoke all on function horsegpt.barn_switch(text), horsegpt.barn_pin_mark(uuid, text), horsegpt.barn_screen_mark(text), horsegpt.barn_sees_all_horses(uuid, uuid) from public, anon, authenticated;
revoke all on function horsegpt.barn_member_add(uuid, uuid, text, text, boolean, boolean, boolean, text[]), horsegpt.barn_code_set(uuid, text), horsegpt.barn_code_show(uuid),
  horsegpt.feet_between(numeric, numeric, numeric, numeric), horsegpt.barn_clock_in(uuid, text, numeric, numeric, text), horsegpt.barn_pin_save(uuid, text), horsegpt.barn_pin_have(uuid),
  horsegpt.barn_kiosk_clock(uuid, text), horsegpt.barn_take(uuid, boolean), horsegpt.shift_swap_ask(uuid, timestamptz, text), horsegpt.shift_swap_answer(uuid, text), horsegpt.barn_screen_start(text),
  horsegpt.barn_screen_pair(uuid, text, text), horsegpt.barn_screen_read(text, date), horsegpt.barn_kid_scores(uuid) from public, anon;
grant execute on function horsegpt.barn_member_add(uuid, uuid, text, text, boolean, boolean, boolean, text[]), horsegpt.barn_code_set(uuid, text), horsegpt.barn_code_show(uuid),
  horsegpt.feet_between(numeric, numeric, numeric, numeric), horsegpt.barn_clock_in(uuid, text, numeric, numeric, text), horsegpt.barn_pin_save(uuid, text), horsegpt.barn_pin_have(uuid),
  horsegpt.barn_kiosk_clock(uuid, text), horsegpt.barn_take(uuid, boolean), horsegpt.shift_swap_ask(uuid, timestamptz, text), horsegpt.shift_swap_answer(uuid, text),
  horsegpt.barn_screen_pair(uuid, text, text), horsegpt.barn_kid_scores(uuid) to authenticated, service_role;
-- The TV has nobody signed in, so the web server calls these two for it. No signed-out visitor can.
revoke all on function horsegpt.barn_screen_start(text), horsegpt.barn_screen_read(text, date) from authenticated;
grant execute on function horsegpt.barn_screen_start(text), horsegpt.barn_screen_read(text, date) to service_role;
