-- The functions members write health records through, each holding its own rule and Admin limit.
-- Undo: supabase/undo/UNDO_20261226160300_horsegpt_health_writing.sql

-- Keeps what a record said before every change, whichever screen or tool made it.
create function horsegpt.keep_record_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (old.occurred_on, old.title, old.details, old.next_due_on, old.expires_on, old.file_paths, old.provider_id, old.kind, old.animal_id, old.only_me)
     is not distinct from (new.occurred_on, new.title, new.details, new.next_due_on, new.expires_on, new.file_paths, new.provider_id, new.kind, new.animal_id, new.only_me) then return null; end if;
  insert into horsegpt.care_record_history (record_id, animal_id, area_code, action, before, written_by, changed_by)
  values (old.id, new.animal_id, old.area_code, 'changed', to_jsonb(old), old.created_by, (select auth.uid()));
  return null;
end $$;
create function horsegpt.keep_record_removed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- When a whole horse or a whole account goes, its records go with it.
  if (old.animal_id is not null and not exists (select 1 from horsegpt.animals a where a.id = old.animal_id))
     or not horsegpt.is_account(old.created_by) then return old; end if;
  insert into horsegpt.care_record_history (record_id, animal_id, area_code, action, reason, before, linked, written_by, changed_by)
  values (old.id, old.animal_id, old.area_code, 'removed', nullif(left(current_setting('horsegpt.remove_reason', true), 300), ''), to_jsonb(old),
    jsonb_build_object(
      'event', (select to_jsonb(e) from horsegpt.calendar_events e where e.source_table = 'care_records' and e.source_id = old.id and e.id = old.calendar_event_id),
      'reminders', (select jsonb_agg(to_jsonb(r)) from horsegpt.event_reminders r join horsegpt.calendar_events e on e.id = r.event_id
                     where e.source_table = 'care_records' and e.source_id = old.id and e.id = old.calendar_event_id),
      'expenses', (select jsonb_agg(x.id) from horsegpt.expenses x where x.care_record_id = old.id)),
    old.created_by, (select auth.uid()));
  return old;
end $$;
create trigger care_records_keep_change after update on horsegpt.care_records for each row execute function horsegpt.keep_record_change();
create trigger care_records_keep_removed before delete on horsegpt.care_records for each row execute function horsegpt.keep_record_removed();

-- "Keep this one to myself" on the add form travels with the details, so the record is hidden from its first moment.
create function horsegpt.care_record_hide_first()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.details ? 'only_me' then
    new.only_me := coalesce((new.details ->> 'only_me')::boolean, false);
    new.details := new.details - 'only_me';
  end if;
  return new;
end $$;
create trigger care_records_hide_first before insert on horsegpt.care_records for each row execute function horsegpt.care_record_hide_first();

-- A file goes on a record only when whoever puts it there may open it: their own, one they can see already, or one that was on this record when it was taken off.
create function horsegpt.care_record_files_yours()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_had text[] := '{}';
begin
  if v_me is null then return new; end if;
  if tg_op = 'UPDATE' then v_had := old.file_paths || array[old.details ->> 'filePath', old.details ->> 'file_path']; end if;
  if exists (select 1 from unnest(new.file_paths || array[new.details ->> 'filePath', new.details ->> 'file_path']) f
              where f is not null and array_position(v_had, f) is null and f not like v_me::text || '/%' and not horsegpt.can_see_record_file(f)
                and not exists (select 1 from horsegpt.care_record_history h
                                 where h.record_id = new.id and h.animal_id = new.animal_id and h.action = 'removed' and h.put_back_at is null
                                   and (h.before -> 'file_paths' ? f or f in (h.before -> 'details' ->> 'filePath', h.before -> 'details' ->> 'file_path'))
                                   and (h.written_by = v_me or horsegpt.health_history_shown(h.record_id, h.animal_id, h.area_code, h.before)))) then
    raise exception 'HG_NOT_YOURS: a file is not yours to use' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function horsegpt.care_record_files_yours() from public, anon, authenticated;
create trigger care_records_files_yours before insert or update of file_paths, details on horsegpt.care_records for each row execute function horsegpt.care_record_files_yours();

-- Fix a record: date, title, next due, end date, who can see it, and any detail. Its date on the calendar moves with it.
create function horsegpt.care_record_fix(p_id uuid, p jsonb, p_version integer default null, p_tz text default 'UTC')
returns integer language plpgsql set search_path = '' as $$
declare r horsegpt.care_records%rowtype; v_due date; v_version integer; v_event uuid; v_name text;
begin
  select * into r from horsegpt.care_records where id = p_id;
  if not found then raise exception 'HG_NOT_FOUND: no such record' using errcode = '42501'; end if;
  if p_version is not null and p_version <> r.version then raise exception 'HG_STALE: somebody changed this record' using errcode = '40001'; end if;
  if (p ? 'only_me') and (p ->> 'only_me')::boolean is distinct from r.only_me
     and not (r.created_by = (select auth.uid()) or horsegpt.horse_owner_or_parent(r.animal_id)) then
    raise exception 'HG_NOT_YOURS: only the owner or the writer can hide a record' using errcode = '42501';
  end if;
  update horsegpt.care_records set
    occurred_on = case when p ? 'occurred_on' then coalesce((p ->> 'occurred_on')::date, occurred_on) else occurred_on end,
    file_paths = case when jsonb_typeof(p -> 'file_paths') = 'array' then array(select f from jsonb_array_elements_text(p -> 'file_paths') f where f = any(file_paths) or f like (select auth.uid())::text || '/%' or horsegpt.can_see_record_file(f)) else file_paths end,
    title = case when p ? 'title' then nullif(btrim(p ->> 'title'), '') else title end,
    next_due_on = case when p ? 'next_due_on' then (p ->> 'next_due_on')::date else next_due_on end,
    expires_on = case when p ? 'expires_on' then (p ->> 'expires_on')::date else expires_on end,
    only_me = case when p ? 'only_me' then coalesce((p ->> 'only_me')::boolean, false) else only_me end,
    details = case when jsonb_typeof(p -> 'details') = 'object' then jsonb_strip_nulls(details || (p -> 'details')) else details end
   where id = p_id returning version, coalesce(next_due_on, expires_on) into v_version, v_due;
  if v_version is null then raise exception 'HG_NOT_YOURS: you can see this record but not change it' using errcode = '42501'; end if;
  if v_due is distinct from coalesce(r.next_due_on, r.expires_on) then
    if v_due is null then
      delete from horsegpt.calendar_events e where e.id = r.calendar_event_id and e.source_table = 'care_records' and e.source_id = r.id and e.status = 'open';
    else
      update horsegpt.calendar_events e set starts_at = v_due::timestamp at time zone e.tz
       where e.id = r.calendar_event_id and e.source_table = 'care_records' and e.source_id = r.id and e.status = 'open' returning e.id into v_event;
      if v_event is null and r.animal_id is not null then
        select coalesce(r.title, k.name) into v_name from horsegpt.care_record_kinds k where k.kind = r.kind;
        insert into horsegpt.calendar_events (animal_id, area_code, kind, title, starts_at, all_day, tz, record_kind, provider_id, source_table, source_id)
        select r.animal_id, r.area_code, case when x.next_due_on is not null then 'due' else 'expires' end,
               left(coalesce(x.title, v_name) || case when x.next_due_on is not null then ' due' else ' expires' end, 200),
               v_due::timestamp at time zone p_tz, true, p_tz, case when x.next_due_on is not null then r.kind end, r.provider_id, 'care_records', r.id
          from horsegpt.care_records x where x.id = p_id returning id into v_event;
        update horsegpt.care_records set calendar_event_id = v_event where id = p_id;
      end if;
    end if;
  end if;
  return v_version;
end $$;

-- Entered in error: the record leaves every list, its next due date leaves the calendar, and a dose it ticked opens again. It can be put back.
create function horsegpt.care_record_remove(p_id uuid, p_reason text default null)
returns uuid language plpgsql set search_path = '' as $$
declare r horsegpt.care_records%rowtype; o record; v_gone uuid;
begin
  select * into r from horsegpt.care_records where id = p_id;
  if not found then raise exception 'HG_NOT_FOUND: no such record' using errcode = '42501'; end if;
  select c.event_id, c.occurs_at into o from horsegpt.calendar_occurrences c where c.record_id = p_id limit 1;
  perform set_config('horsegpt.remove_reason', coalesce(p_reason, ''), true);
  delete from horsegpt.care_records where id = p_id returning id into v_gone;
  perform set_config('horsegpt.remove_reason', '', true);
  if v_gone is null then raise exception 'HG_NOT_YOURS: you can see this record but not take it off' using errcode = '42501'; end if;
  delete from horsegpt.calendar_events e where e.id = r.calendar_event_id and e.source_table = 'care_records' and e.source_id = r.id and e.status = 'open';
  if o.event_id is not null then perform horsegpt.calendar_complete(o.event_id, o.occurs_at, 'reopen'); end if;
  return (select h.id from horsegpt.care_record_history h where h.record_id = p_id and h.action = 'removed' order by h.changed_at desc limit 1);
end $$;

create function horsegpt.care_record_put_back(p_history uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h horsegpt.care_record_history%rowtype; r horsegpt.care_records%rowtype; e horsegpt.calendar_events%rowtype; v_me uuid := (select auth.uid());
begin
  select * into h from horsegpt.care_record_history where id = p_history and action = 'removed' and put_back_at is null for update;
  if not found or not horsegpt.is_member() or h.animal_id is null
     or not (horsegpt.can_edit_horse(h.animal_id, h.area_code) and (h.written_by = v_me or horsegpt.health_history_shown(h.record_id, h.animal_id, h.area_code, h.before))) then
    raise exception 'HG_NOT_FOUND: nothing to put back' using errcode = '42501';
  end if;
  r := jsonb_populate_record(null::horsegpt.care_records, h.before);
  r.animal_id := h.animal_id;
  r.calendar_event_id := null;
  r.version := r.version + 1;
  if not exists (select 1 from horsegpt.providers p where p.id = r.provider_id) then r.provider_id := null; end if;
  insert into horsegpt.care_records select r.*;
  if jsonb_typeof(h.linked -> 'event') = 'object' then
    e := jsonb_populate_record(null::horsegpt.calendar_events, h.linked -> 'event');
    e.animal_id := h.animal_id;
    e.provider_id := r.provider_id;
    if e.status = 'open' and not exists (select 1 from horsegpt.calendar_events x where x.id = e.id) then
      insert into horsegpt.calendar_events select e.*;
      insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel)
      select e.id, (m ->> 'user_id')::uuid, (m ->> 'minutes_before')::integer, m ->> 'channel'
        from jsonb_array_elements(case when jsonb_typeof(h.linked -> 'reminders') = 'array' then h.linked -> 'reminders' else '[]'::jsonb end) m
       where horsegpt.is_account((m ->> 'user_id')::uuid)
      on conflict do nothing;
      update horsegpt.care_records set calendar_event_id = e.id where id = r.id;
    end if;
  end if;
  if jsonb_typeof(h.linked -> 'expenses') = 'array' then
    update horsegpt.expenses x set care_record_id = r.id where x.id in (select (j #>> '{}')::uuid from jsonb_array_elements(h.linked -> 'expenses') j) and x.care_record_id is null;
  end if;
  update horsegpt.care_record_history set put_back_at = now() where id = h.id;
  return r.id;
end $$;

-- A new kind on Admin's list is a kind records can have.
create function horsegpt.health_list_kind()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.list <> 'kind' then return null; end if;
  if not exists (select 1 from horsegpt.management_areas m where m.code = new.data ->> 'area') then
    raise exception 'HG_BAD_KIND: pick an area that exists' using errcode = '22023';
  end if;
  insert into horsegpt.care_record_kinds (kind, area_code, name)
  values (coalesce(new.data ->> 'kind', new.key), new.data ->> 'area', left(new.label, 60)) on conflict (kind) do nothing;
  return null;
end $$;
create trigger health_lists_kind after insert or update of data on horsegpt.health_lists for each row execute function horsegpt.health_list_kind();
create trigger health_lists_touch before update on horsegpt.health_lists for each row execute function horsegpt.touch_updated_at();

-- The longest of Admin's choices, so nobody asks for longer than the screen offers.
create function horsegpt.health_longest(p_key text)
returns integer language sql stable security definer set search_path = '' as $$
  select max(x::integer) from horsegpt.system_settings s, regexp_split_to_table(s.value #>> '{}', '\s*,\s*') x where s.key = p_key and x ~ '^[0-9]{1,5}$';
$$;

-- The groups that were shut to a link's maker when they made it, so weren't in it. For the owner that is all four: their own link carries what they chose to send.
alter table horsegpt.health_shares add column left_out text[] not null default '{}';
-- True when the owner has shut a group since, which the link may still hold.
create function horsegpt.health_link_shut(p_animal uuid, p_left_out text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from unnest(array['medical', 'regimens', 'feed', 'papers']) g where not g = any (p_left_out) and horsegpt.horse_field_audience(p_animal, g) = 'owner');
$$;
revoke all on function horsegpt.health_link_shut(uuid, text[]) from public, anon, authenticated;

-- Links to records. A note comes only through a link an adult made: nobody unknown writes to a member under 18.
create function horsegpt.health_share_add(p_animal uuid, p_path text, p_expires timestamptz, p_label text default null, p_files text[] default '{}', p_notes boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_max integer := horsegpt.setting_int('health_shares_max', 20); v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.flag_on('health_share_links') then raise exception 'HG_CLOSED: links are switched off' using errcode = '42501'; end if;
  if not horsegpt.can_see_horse(p_animal, 'health') or p_path not like v_me::text || '/care-share/%' then raise exception 'HG_NOT_YOURS: not your horse' using errcode = '42501'; end if;
  if exists (select 1 from unnest(p_files) f where f not like v_me::text || '/%' and not horsegpt.can_see_record_file(f)) then raise exception 'HG_NOT_YOURS: a file is not yours to share' using errcode = '42501'; end if;
  -- An hour over, for a slow save.
  if p_expires is null or p_expires <= now() or p_expires > now() + make_interval(hours => 1 + coalesce(horsegpt.health_longest('health_share_choices'), 0)) then
    raise exception 'HG_BAD_TIME: pick one of the times offered' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.health_shares s where s.maker_id = v_me and s.revoked_at is null and s.expires_at > now()) >= v_max then
    raise exception 'HG_RATE_LIMIT: % at most', v_max using errcode = '54000';
  end if;
  insert into horsegpt.health_shares (maker_id, animal_id, path, label, files, notes_open, expires_at, left_out)
  values (v_me, p_animal, p_path, nullif(btrim(p_label), ''), coalesce(p_files, '{}'), p_notes and horsegpt.is_adult_account(v_me), p_expires,
    array(select g from unnest(array['medical', 'regimens', 'feed', 'papers']) g where horsegpt.horse_owner_or_parent(p_animal) or horsegpt.health_closed(p_animal, g))) returning id into v_id;
  return v_id;
end $$;

-- Whoever made a link can end it, and so can the horse's owner.
create function horsegpt.health_share_end(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  update horsegpt.health_shares set revoked_at = now() where id = p_id and revoked_at is null
     and horsegpt.health_link_mine(maker_id, animal_id) returning path into v_path;
  if v_path is null then raise exception 'HG_NOT_FOUND: no such link' using errcode = '42501'; end if;
  return v_path;
end $$;

-- For the page behind a link, which has no signed-in member: only the server may call these two.
create function horsegpt.health_share_open(p_path text, p_file integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s horsegpt.health_shares%rowtype;
begin
  select * into s from horsegpt.health_shares where path = p_path;
  if not found then return jsonb_build_object('known', false); end if;
  -- The link stops when its maker can't see the horse's records any more, such as after a sale, or when the owner has shut a group since.
  if s.revoked_at is not null or s.expires_at <= now() or not horsegpt.flag_on('health_share_links') or not horsegpt._horse_can(s.maker_id, s.animal_id, 'health', false)
     or horsegpt.health_link_shut(s.animal_id, s.left_out) then
    return jsonb_build_object('known', true, 'open', false);
  end if;
  insert into horsegpt.health_share_views (share_id, what) values (s.id, case when p_file is null then 'opened' else 'file' end);
  return jsonb_build_object('known', true, 'open', true, 'files', to_jsonb(s.files),
    'notes', s.notes_open and (select count(*) from horsegpt.health_share_notes n where n.share_id = s.id) < horsegpt.setting_int('health_share_notes_max', 5));
end $$;

create function horsegpt.health_share_note(p_path text, p_name text, p_clinic text, p_body text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare s horsegpt.health_shares%rowtype; v_horse text;
begin
  select * into s from horsegpt.health_shares where path = p_path for update;
  if not found or not s.notes_open or s.revoked_at is not null or s.expires_at <= now() or not horsegpt._horse_can(s.maker_id, s.animal_id, 'health', false)
     or horsegpt.health_link_shut(s.animal_id, s.left_out) or not horsegpt.flag_on('health_share_links')
     or (select count(*) from horsegpt.health_share_notes n where n.share_id = s.id) >= horsegpt.setting_int('health_share_notes_max', 5) then return false; end if;
  insert into horsegpt.health_share_notes (share_id, writer_name, clinic, body) values (s.id, btrim(p_name), nullif(btrim(p_clinic), ''), btrim(p_body));
  select coalesce(nullif(btrim(a.barn_name), ''), a.name) into v_horse from horsegpt.animals a where a.id = s.animal_id;
  perform horsegpt.notify(s.maker_id, 'reminders', 'health_note', left('A note came back about ' || v_horse, 200), 'From ' || btrim(p_name), '/care/' || s.animal_id || '/report#links', null, 'animal', s.animal_id);
  return true;
end $$;

-- Keeping a note puts it on the horse as a vet visit, written by the member who keeps it. The writer's name stays in the details, never in the title.
create function horsegpt.health_share_note_keep(p_note uuid, p_tz text default 'UTC')
returns uuid language plpgsql security definer set search_path = '' as $$
declare n horsegpt.health_share_notes%rowtype; s horsegpt.health_shares%rowtype; v_id uuid;
begin
  select * into n from horsegpt.health_share_notes where id = p_note and saved_record_id is null for update;
  if found then select * into s from horsegpt.health_shares where id = n.share_id and maker_id = (select auth.uid()); end if;
  if s.id is null or not (horsegpt.can_edit_horse(s.animal_id, 'health') or horsegpt.can_add_animal_records(s.animal_id, 'health')) then
    raise exception 'HG_NOT_FOUND: no such note' using errcode = '42501';
  end if;
  insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, created_by)
  values (s.animal_id, 'health', 'vet_visit', (n.created_at at time zone p_tz)::date, 'Note sent back through a link',
          jsonb_build_object('findings', n.body, 'givenBy', concat_ws(', ', n.writer_name, n.clinic), 'from', 'share_link'), (select auth.uid())) returning id into v_id;
  update horsegpt.health_share_notes set saved_record_id = v_id where id = n.id;
  return v_id;
end $$;

-- Asking to see a horse's records. The asker picks why from a list and can't write words of their own.
create function horsegpt.health_ask(p_animal uuid, p_why text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_horse text; v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.flag_on('health_ask_access') then raise exception 'HG_CLOSED: asking is switched off' using errcode = '42501'; end if;
  select a.owner_id, coalesce(nullif(btrim(a.barn_name), ''), a.name) into v_owner, v_horse from horsegpt.animals a where a.id = p_animal;
  if v_owner is null or v_owner = v_me or not horsegpt.can_view_animal(p_animal) or horsegpt.blocked_either(v_owner) then raise exception 'HG_NOT_FOUND: no such horse' using errcode = '42501'; end if;
  if horsegpt.can_see_horse(p_animal, 'health') then raise exception 'HG_ALREADY: you can see them already' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('health_ask:' || v_me::text, 0));
  if (select count(*) from horsegpt.health_asks x where x.asker_id = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('health_asks_per_day', 10) then
    raise exception 'HG_DAILY_LIMIT: that is all for today' using errcode = '54000';
  end if;
  insert into horsegpt.health_asks (animal_id, asker_id, why) values (p_animal, v_me, p_why)
  on conflict (animal_id, asker_id) where status = 'waiting' do nothing returning id into v_id;
  if v_id is null then raise exception 'HG_ALREADY: you asked already' using errcode = '22023'; end if;
  perform horsegpt.notify(v_owner, 'reminders', 'health_ask', left('Somebody asked to see ' || v_horse || '''s health records', 200), 'You pick yes or no.', '/health/asks', v_me, 'animal', p_animal);
  return v_id;
end $$;

create function horsegpt.health_ask_answer(p_id uuid, p_yes boolean, p_days integer default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); q horsegpt.health_asks%rowtype; v_horse text; v_until timestamptz := now() + make_interval(days => coalesce(p_days, 0)); v_live boolean;
begin
  select * into q from horsegpt.health_asks where id = p_id and status = 'waiting' for update;
  if not found or not horsegpt.is_member() or not horsegpt.horse_owner_or_parent(q.animal_id) then raise exception 'HG_NOT_FOUND: no such ask' using errcode = '42501'; end if;
  if p_yes and (coalesce(p_days, 0) < 1 or p_days > coalesce(horsegpt.health_longest('health_access_choices'), 0)) then raise exception 'HG_BAD_TIME: pick how long' using errcode = '22023'; end if;
  if p_yes and not horsegpt.account_active(q.asker_id) then raise exception 'HG_NOT_FOUND: that member is gone' using errcode = '42501'; end if;
  update horsegpt.health_asks set status = case when p_yes then 'yes' else 'no' end, days = case when p_yes then p_days end, decided_by = v_me, decided_at = now() where id = q.id;
  if p_yes then
    select s.revoked_at is null and (s.expires_at is null or s.expires_at > now()) into v_live
      from horsegpt.horse_shares s where s.animal_id = q.animal_id and s.user_id = q.asker_id for update;
    if v_live then
      -- Somebody who has the horse shared keeps that share as it is. The records open for the days picked, and health access with no end stays that way.
      update horsegpt.horse_shares s set can_see_health = true, health_until = greatest(s.health_until, v_until)
       where s.animal_id = q.animal_id and s.user_id = q.asker_id and not (s.can_see_health and s.health_until is null);
    else
      insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_see_money, can_edit, granted_by, expires_at)
      values (q.animal_id, q.asker_id, case when q.why in ('vet', 'trainer') then q.why else 'other' end, true, false, false, v_me, v_until)
      on conflict (animal_id, user_id) do update set can_see_health = true, role = excluded.role, can_see_money = false, can_edit = false, health_areas = '{}',
        granted_by = excluded.granted_by, revoked_at = null, expires_at = excluded.expires_at, health_until = null;
    end if;
  end if;
  select coalesce(nullif(btrim(a.barn_name), ''), a.name) into v_horse from horsegpt.animals a where a.id = q.animal_id;
  perform horsegpt.notify(q.asker_id, 'reminders', 'health_ask_answer', left(case when p_yes then 'You can see ' || v_horse || '''s health records now' else 'The owner said no to showing ' || v_horse || '''s health records' end, 200),
    null, case when p_yes then '/care/' || q.animal_id end, v_me, 'animal', q.animal_id);
  return case when p_yes then 'yes' else 'no' end;
end $$;

-- An invite the owner sends is a share of its own, so the days of an earlier yes no longer count.
CREATE OR REPLACE FUNCTION horsegpt.care_invite_accept(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_inv horsegpt.care_invites%rowtype; v_email text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_inv from horsegpt.care_invites i where i.code = p_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = '22023';
  end if;
  select u.email into v_email from auth.users u where u.id = v_me;
  if v_inv.invitee_email_hash is not null and v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(v_email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = '42501';
  end if;
  if v_inv.barn_id is not null then
    if exists (select 1 from horsegpt.profiles p where p.id = v_inv.barn_id and p.owner_id = v_me) then
      raise exception 'HG_OWN_BARN: you already own this barn' using errcode = '22023';
    end if;
    insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, all_horses,
                                       horse_ids, invited_by, invited_at, accepted_at, health_areas)
    values (v_inv.barn_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit,
            v_inv.all_horses, v_inv.horse_ids, v_inv.created_by, v_inv.created_at, now(), v_inv.health_areas)
    on conflict (barn_id, user_id) do update
      set can_see_health = excluded.can_see_health, role = excluded.role, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, all_horses = excluded.all_horses, horse_ids = excluded.horse_ids,
          invited_by = excluded.invited_by, accepted_at = now(), removed_at = null, acts_for_owner = false,
          health_areas = excluded.health_areas;
    if v_inv.role = 'client' and cardinality(v_inv.horse_ids) > 0 then
      update horsegpt.barn_horses bh
         set client_user_id = coalesce(bh.client_user_id, v_me), billpayer_user_id = coalesce(bh.billpayer_user_id, v_me)
       where bh.barn_id = v_inv.barn_id and bh.animal_id = any (v_inv.horse_ids);
    end if;
  else
    if exists (select 1 from horsegpt.animals a where a.id = v_inv.animal_id and a.owner_id = v_me) then
      raise exception 'HG_OWN_HORSE: you already own this horse' using errcode = '22023';
    end if;
    insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_see_money, can_edit, granted_by, health_areas)
    values (v_inv.animal_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit, v_inv.created_by,
            v_inv.health_areas)
    on conflict (animal_id, user_id) do update
      set can_see_health = excluded.can_see_health, role = excluded.role, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, granted_by = excluded.granted_by, revoked_at = null, expires_at = null, health_until = null,
          health_areas = excluded.health_areas;
  end if;
  update horsegpt.care_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  return jsonb_build_object('barn_id', v_inv.barn_id, 'animal_id', v_inv.animal_id, 'role', v_inv.role);
end $function$;

-- Watch a horse after it may have been near a sick one. The checks go on the calendar like any repeating item.
create function horsegpt.health_watch_start(p_animal uuid, p_first timestamptz, p_tz text, p_alert uuid default null, p_reason text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_days integer := horsegpt.setting_int('health_watch_days', 14); v_checks integer := horsegpt.setting_int('health_watch_checks', 2);
        v_day date := (p_first at time zone p_tz)::date; v_id uuid; v_ev uuid;
begin
  if not horsegpt.is_member() or not horsegpt.flag_on('health_watch') then raise exception 'HG_CLOSED: watching is switched off' using errcode = '42501'; end if;
  if not horsegpt.can_edit_horse(p_animal, 'health') then raise exception 'HG_NOT_YOURS: not your horse' using errcode = '42501'; end if;
  -- A watch whose days are up makes room for the next one by itself.
  update horsegpt.health_watches set ended_at = now() where animal_id = p_animal and ended_at is null and ends_on < v_day;
  insert into horsegpt.health_watches (animal_id, alert_id, reason, starts_on, ends_on, checks_a_day, created_by)
  values (p_animal, p_alert, nullif(btrim(p_reason), ''), v_day, v_day + v_days - 1, v_checks, v_me)
  on conflict (animal_id) where ended_at is null do nothing returning id into v_id;
  if v_id is null then raise exception 'HG_ALREADY: this horse is being watched' using errcode = '22023'; end if;
  insert into horsegpt.calendar_events (created_by, animal_id, area_code, kind, title, notes, starts_at, tz, repeat_freq, repeat_interval, repeat_count, source_table, source_id)
  values (v_me, p_animal, 'health', 'health_check', 'Temperature check', nullif(btrim(p_reason), ''), p_first, p_tz, 'hourly', 24 / v_checks, v_days * v_checks, 'health_watches', v_id) returning id into v_ev;
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, v_me, 0);
  update horsegpt.health_watches set calendar_event_id = v_ev where id = v_id;
  return v_id;
end $$;

create function horsegpt.health_watch_end(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare w horsegpt.health_watches%rowtype;
begin
  select * into w from horsegpt.health_watches where id = p_id and ended_at is null for update;
  if not found or not horsegpt.can_edit_horse(w.animal_id, 'health') then raise exception 'HG_NOT_FOUND: no such watch' using errcode = '42501'; end if;
  update horsegpt.health_watches set ended_at = now(), ends_on = greatest(starts_on, least(ends_on, current_date)) where id = w.id;
  update horsegpt.calendar_events set status = 'cancelled' where id = w.calendar_event_id and status = 'open';
end $$;

revoke all on function horsegpt.keep_record_change(), horsegpt.keep_record_removed(), horsegpt.care_record_hide_first(), horsegpt.health_list_kind(), horsegpt.health_longest(text),
  horsegpt.care_record_fix(uuid, jsonb, integer, text), horsegpt.care_record_remove(uuid, text), horsegpt.care_record_put_back(uuid),
  horsegpt.health_share_add(uuid, text, timestamptz, text, text[], boolean), horsegpt.health_share_end(uuid), horsegpt.health_share_open(text, integer),
  horsegpt.health_share_note(text, text, text, text), horsegpt.health_share_note_keep(uuid, text), horsegpt.health_ask(uuid, text),
  horsegpt.health_ask_answer(uuid, boolean, integer), horsegpt.health_watch_start(uuid, timestamptz, text, uuid, text), horsegpt.health_watch_end(uuid) from public, anon, authenticated;
grant execute on function horsegpt.care_record_fix(uuid, jsonb, integer, text), horsegpt.care_record_remove(uuid, text), horsegpt.care_record_put_back(uuid),
  horsegpt.health_share_add(uuid, text, timestamptz, text, text[], boolean), horsegpt.health_share_end(uuid), horsegpt.health_share_note_keep(uuid, text),
  horsegpt.health_ask(uuid, text), horsegpt.health_ask_answer(uuid, boolean, integer), horsegpt.health_watch_start(uuid, timestamptz, text, uuid, text),
  horsegpt.health_watch_end(uuid) to authenticated, service_role;
grant execute on function horsegpt.health_share_open(text, integer), horsegpt.health_share_note(text, text, text, text) to service_role;
