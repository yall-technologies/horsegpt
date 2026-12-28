-- Foal watch: a team for one mare, a foaling alarm that tells all of them at once, who is on it, and an address for her alarm or camera. Additive.
-- Undo: web/supabase/undo/UNDO_20261226220400_horsegpt_foal_watch_team.sql
-- The device's code stays in the locked part of the database. People on the team see the mare's watch, never her other records.
create table if not exists horsegpt.foal_watch_people (
  id uuid primary key default gen_random_uuid(),
  breeding_id uuid not null references horsegpt.breedings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (breeding_id, user_id)
);
create index if not exists idx_foal_watch_people_user on horsegpt.foal_watch_people (user_id);
create index if not exists idx_foal_watch_people_by on horsegpt.foal_watch_people (added_by);

create table if not exists horsegpt.foal_alarms (
  id uuid primary key default gen_random_uuid(),
  breeding_id uuid not null references horsegpt.breedings (id) on delete cascade,
  source text not null default 'person' check (source in ('person', 'device')),
  raised_by uuid references auth.users (id) on delete set null,
  raised_at timestamptz not null default now(),
  note text check (char_length(note) <= 300),
  taken_by uuid references auth.users (id) on delete set null,
  taken_at timestamptz,
  ended_by uuid references auth.users (id) on delete set null,
  ended_at timestamptz,
  ended_as text check (ended_as in ('foaled', 'false_alarm', 'still_watching'))
);
create unique index if not exists foal_alarms_one_open on horsegpt.foal_alarms (breeding_id) where ended_at is null;
create index if not exists idx_foal_alarms_breeding on horsegpt.foal_alarms (breeding_id, raised_at desc);
create index if not exists idx_foal_alarms_raised_by on horsegpt.foal_alarms (raised_by);
create index if not exists idx_foal_alarms_taken_by on horsegpt.foal_alarms (taken_by);
create index if not exists idx_foal_alarms_ended_by on horsegpt.foal_alarms (ended_by);

create table if not exists horsegpt_lockbox.foal_devices (
  breeding_id uuid primary key references horsegpt.breedings (id) on delete cascade,
  row_uuid uuid not null default gen_random_uuid() unique,
  token text not null unique default translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_') check (token ~ '^[A-Za-z0-9_-]{20,40}$'),
  is_on boolean not null default true,
  heard_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function horsegpt.blocks_between(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.blocks b where (b.blocker = p_a and b.blocked = p_b) or (b.blocker = p_b and b.blocked = p_a));
$$;
-- Everyone on one mare's watch. Level 2 runs it: her owner and whoever edits her, or, when she is only a typed name, whoever typed the breeding. Naming somebody
-- else's mare in a breeding gives nothing. Level 1 was added by someone who still runs it. A block with her owner, or with who added them, ends either one.
-- told: who an alarm goes to.
create or replace function horsegpt.foal_watch_all(p_breeding uuid)
returns table (who uuid, level int, told boolean) language sql stable security definer set search_path = '' as $$
  with b as (select x.id, x.created_by, x.mare_animal_id, a.owner_id from horsegpt.breedings x left join horsegpt.animals a on a.id = x.mare_animal_id where x.id = p_breeding),
  runs as (
    select k.who, k.who in (b.owner_id, b.created_by) as told
      from b cross join lateral (
        select b.owner_id as who
        union select b.created_by where b.mare_animal_id is null
        union select coalesce(t.party_user_id, p.owner_id) from horsegpt.animal_ties t left join horsegpt.profiles p on p.id = t.party_profile_id
               where t.animal_id = b.mare_animal_id and t.status = 'active' and (t.end_date is null or t.end_date >= current_date) and t.permission in ('manage', 'edit')) k
     where k.who is not null and not horsegpt.blocks_between(k.who, b.owner_id))
  select r.who, 2, coalesce(r.told, false) from runs r
  union all
  select w.user_id, 1, true from horsegpt.foal_watch_people w
   where w.breeding_id = p_breeding and w.added_by in (select r.who from runs r) and w.user_id not in (select r.who from runs r)
     and not exists (select 1 from runs r where (r.told or r.who = w.added_by) and horsegpt.blocks_between(r.who, w.user_id));
$$;
-- 2 runs the watch, 1 is on the team, 0 is neither.
create or replace function horsegpt.foal_watch_level(p_breeding uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select max(w.level) from horsegpt.foal_watch_all(p_breeding) w where w.who = (select auth.uid()) and horsegpt.is_member()), 0);
$$;

create or replace function horsegpt.foal_watch_add(p_breeding uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_mare text;
begin
  if horsegpt.foal_watch_level(p_breeding) < 2 then raise exception 'HG_NOT_FOUND: that mare is not yours' using errcode = '42501'; end if;
  if p_user is null or not horsegpt.account_active(p_user) or horsegpt.blocked_either(p_user) or not horsegpt.is_connected(v_me, p_user) then
    raise exception 'HG_NOT_CONNECTED: you both need to follow each other first' using errcode = '22023';
  end if;
  if horsegpt.youth_message_rule(v_me, p_user) <> 'ok' then raise exception 'HG_YOUTH: ask their parent first' using errcode = '22023'; end if;
  perform 1 from horsegpt.breedings b where b.id = p_breeding for update;
  if (select count(*) from horsegpt.foal_watch_all(p_breeding) w where w.level = 1) >= horsegpt.setting_int('foal_team_max', 20) then raise exception 'HG_LIMIT: that team is full' using errcode = '54000'; end if;
  insert into horsegpt.foal_watch_people as w (breeding_id, user_id, added_by) values (p_breeding, p_user, v_me)
  on conflict (breeding_id, user_id) do update set added_by = excluded.added_by where not exists (select 1 from horsegpt.foal_watch_all(p_breeding) t where t.who = w.user_id);
  if found then
    select coalesce(m.barn_name, m.name, b.mare_name) into v_mare from horsegpt.breedings b left join horsegpt.animals m on m.id = b.mare_animal_id where b.id = p_breeding;
    perform horsegpt.notify(p_user, 'safety', 'foal_watch_team', 'You''re on ' || coalesce(v_mare, 'a mare') || '''s foal watch', null, '/breeding/watch/' || p_breeding::text, v_me, 'breeding', p_breeding);
  end if;
end $$;
create or replace function horsegpt.foal_watch_remove(p_breeding uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.foal_watch_level(p_breeding) < 2 and p_user is distinct from (select auth.uid()) then raise exception 'HG_NOT_FOUND: that mare is not yours' using errcode = '42501'; end if;
  delete from horsegpt.foal_watch_people w where w.breeding_id = p_breeding and w.user_id = p_user;
end $$;

-- Who hears it when p_actor speaks: everyone told, except people with a block between them. Urgent notices pass the usual block check, so it is made here.
create or replace function horsegpt.foal_watch_who(p_breeding uuid, p_actor uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select w.who from horsegpt.foal_watch_all(p_breeding) w where w.told and (p_actor is null or not horsegpt.blocks_between(w.who, p_actor));
$$;
-- Tells all of them. Urgent, so it goes under safety.
create or replace function horsegpt.foal_watch_tell(p_breeding uuid, p_kind text, p_title text, p_body text, p_actor uuid)
returns void language sql security definer set search_path = '' as $$
  select horsegpt.notify(w, 'safety', p_kind, p_title, p_body, '/breeding/watch/' || p_breeding::text, p_actor, 'breeding', p_breeding) from horsegpt.foal_watch_who(p_breeding, p_actor) w;
$$;
create or replace function horsegpt.foal_alarm_start(p_breeding uuid, p_source text, p_by uuid, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_mare text;
begin
  insert into horsegpt.foal_alarms (breeding_id, source, raised_by, note) values (p_breeding, p_source, p_by, nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  on conflict (breeding_id) where ended_at is null do nothing returning id into v_id;
  if v_id is null then return (select a.id from horsegpt.foal_alarms a where a.breeding_id = p_breeding and a.ended_at is null); end if; -- already ringing, nobody is told twice
  select coalesce(m.barn_name, m.name, b.mare_name) into v_mare from horsegpt.breedings b left join horsegpt.animals m on m.id = b.mare_animal_id where b.id = p_breeding;
  perform horsegpt.foal_watch_tell(p_breeding, 'foal_alarm', 'FOALING NOW: ' || coalesce(v_mare, 'your mare'), coalesce(nullif(btrim(coalesce(p_note, '')), ''), case p_source when 'device' then 'Her alarm went off.' else 'Someone is calling for help.' end), p_by);
  return v_id;
end $$;
create or replace function horsegpt.foal_alarm_raise(p_breeding uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.foal_watch_level(p_breeding) < 1 then raise exception 'HG_NOT_FOUND: you are not on that watch' using errcode = '42501'; end if;
  if not horsegpt.horse_switch('foal_alarms_on') then raise exception 'HG_OFF: alarms are switched off' using errcode = '22023'; end if;
  -- Someone on her team I may not write to, under the under-18 rules: the alarm still rings, without my words.
  if exists (select 1 from horsegpt.foal_watch_who(p_breeding, (select auth.uid())) w where w <> (select auth.uid()) and horsegpt.youth_message_rule((select auth.uid()), w) <> 'ok') then p_note := null; end if;
  return horsegpt.foal_alarm_start(p_breeding, 'person', (select auth.uid()), p_note);
end $$;
create or replace function horsegpt.foal_alarm_take(p_alarm uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); a horsegpt.foal_alarms;
begin
  select * into a from horsegpt.foal_alarms x where x.id = p_alarm for update;
  if a.id is null or horsegpt.foal_watch_level(a.breeding_id) < 1 then raise exception 'HG_NOT_FOUND: you are not on that watch' using errcode = '42501'; end if;
  if a.ended_at is not null or a.taken_by is not null then return; end if; -- the first one to say so has it
  update horsegpt.foal_alarms set taken_by = v_me, taken_at = now() where id = p_alarm;
  perform horsegpt.foal_watch_tell(a.breeding_id, 'foal_alarm_taken', coalesce(horsegpt.display_name_safe(v_me), 'Someone') || ' is on it', null, v_me);
end $$;
create or replace function horsegpt.foal_alarm_end(p_alarm uuid, p_as text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); a horsegpt.foal_alarms;
begin
  select * into a from horsegpt.foal_alarms x where x.id = p_alarm for update;
  if a.id is null or horsegpt.foal_watch_level(a.breeding_id) < 1 then raise exception 'HG_NOT_FOUND: you are not on that watch' using errcode = '42501'; end if;
  if a.ended_at is not null then return; end if;
  update horsegpt.foal_alarms set ended_by = v_me, ended_at = now(), ended_as = p_as where id = p_alarm;
  perform horsegpt.foal_watch_tell(a.breeding_id, 'foal_alarm_over', case p_as when 'foaled' then 'She foaled. The alarm is over.' when 'false_alarm' then 'False alarm. She has not foaled.' else 'Alarm over. Keep watching.' end, null, v_me);
end $$;

-- The device's address, for the people who run the watch. A new code turns the old one off.
create or replace function horsegpt.foal_device(p_breeding uuid, p_new boolean default false, p_on boolean default null)
returns table (token text, is_on boolean, heard_at timestamptz) language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.foal_watch_level(p_breeding) < 2 then raise exception 'HG_NOT_FOUND: that mare is not yours' using errcode = '42501'; end if;
  if p_new then
    insert into horsegpt_lockbox.foal_devices as d (breeding_id) values (p_breeding)
    on conflict (breeding_id) do update set token = translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_'), is_on = true, heard_at = null;
  end if;
  if p_on is not null then update horsegpt_lockbox.foal_devices d set is_on = p_on where d.breeding_id = p_breeding; end if;
  return query select d.token, d.is_on, d.heard_at from horsegpt_lockbox.foal_devices d where d.breeding_id = p_breeding;
end $$;
-- What a device says: 'ok' that it is alive, or 'alarm'. Only the server calls this. An unknown code gets the same silent answer.
create or replace function horsegpt.foal_device_call(p_token text, p_alarm boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_breeding uuid;
begin
  if not horsegpt.horse_switch('foal_sensors_on') then return false; end if;
  select d.breeding_id into v_breeding from horsegpt_lockbox.foal_devices d join horsegpt.breedings b on b.id = d.breeding_id
   where d.token = p_token and d.is_on and b.status in ('booked', 'bred', 'in_foal');
  if v_breeding is null then return false; end if;
  -- Alarms and signs of life are counted apart, so a chatty device can't use up its own alarm.
  if not horsegpt_lockbox.rate_ok(case when p_alarm then 'foal_device_alarm' else 'foal_device' end, p_token, horsegpt.setting_int('foal_sensor_calls_per_hour', 240), interval '1 hour') then return false; end if;
  update horsegpt_lockbox.foal_devices set heard_at = now() where breeding_id = v_breeding;
  -- Somebody just ended it, so a device that keeps calling stays quiet for a few minutes.
  if p_alarm and horsegpt.horse_switch('foal_alarms_on') and not exists (select 1 from horsegpt.foal_alarms a where a.breeding_id = v_breeding
       and a.ended_at > now() - make_interval(mins => horsegpt.setting_int('foal_alarm_rest_minutes', 5))) then perform horsegpt.foal_alarm_start(v_breeding, 'device', null, null); end if;
  return true;
end $$;

-- The watches I run or am on, with the open alarm and whether her device has gone quiet.
create or replace function horsegpt.my_foal_watches(p_breeding uuid default null)
returns table (breeding_id uuid, level int, mare_animal_id uuid, mare_name text, stallion_name text, status text, last_bred date, due_on date, foaled_on date,
  alarm_id uuid, alarm_at timestamptz, alarm_source text, alarm_note text, alarm_by text, taken_by text, taken_at timestamptz,
  device_on boolean, device_heard timestamptz, device_quiet boolean, team jsonb)
language sql stable security definer set search_path = '' as $$
  select b.id, w.level, case when w.level = 2 then b.mare_animal_id end, coalesce(m.barn_name, m.name, b.mare_name), coalesce(s.name, b.stallion_name), b.status, lb.d,
         coalesce(b.due_on, lb.d + horsegpt.setting_int('gestation_days', 340)), b.foaled_on,
         a.id, a.raised_at, a.source, case when not k.hush then a.note end, case when not k.hush then horsegpt.display_name_safe(a.raised_by) end, horsegpt.display_name_safe(a.taken_by), a.taken_at,
         d.is_on, d.heard_at, d.is_on and d.heard_at is not null and d.heard_at < now() - make_interval(mins => horsegpt.setting_int('foal_sensor_quiet_minutes', 10)),
         (select coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'name', horsegpt.display_name_safe(p.user_id)) order by p.created_at), '[]'::jsonb) from horsegpt.foal_watch_people p where p.breeding_id = b.id and p.user_id in (select t.who from horsegpt.foal_watch_all(b.id) t))
    from (select x.id from horsegpt.breedings x where x.created_by = (select auth.uid())
          union select x.id from horsegpt.breedings x join horsegpt.animals h on h.id = x.mare_animal_id where h.owner_id = (select auth.uid())
          union select x.id from horsegpt.breedings x where x.mare_animal_id in (select t.animal_id from horsegpt.animal_ties t left join horsegpt.profiles p on p.id = t.party_profile_id where t.status = 'active' and (select auth.uid()) in (t.party_user_id, p.owner_id))
          union select p.breeding_id from horsegpt.foal_watch_people p where p.user_id = (select auth.uid())) mine
    join horsegpt.breedings b on b.id = mine.id
   cross join lateral (select horsegpt.foal_watch_level(b.id) as level) w
    left join horsegpt.animals m on m.id = coalesce(b.recipient_animal_id, b.mare_animal_id) left join horsegpt.animals s on s.id = b.stallion_animal_id
    left join lateral (select max(x) d from unnest(b.bred_dates) x) lb on true
    left join horsegpt.foal_alarms a on a.breeding_id = b.id and a.ended_at is null
   cross join lateral (select horsegpt.blocks_between(a.raised_by, (select auth.uid())) as hush) k
    left join horsegpt_lockbox.foal_devices d on d.breeding_id = b.id
   where w.level > 0 and (p_breeding is null or b.id = p_breeding) and (p_breeding is not null or b.status in ('bred', 'in_foal') or a.id is not null)
   order by a.raised_at nulls last, 8 nulls last limit 200;
$$;

alter table horsegpt.foal_watch_people enable row level security;
alter table horsegpt.foal_watch_people force row level security;
alter table horsegpt.foal_alarms enable row level security;
alter table horsegpt.foal_alarms force row level security;
alter table horsegpt_lockbox.foal_devices enable row level security;
alter table horsegpt_lockbox.foal_devices force row level security;
create policy foal_watch_people_select on horsegpt.foal_watch_people for select to authenticated using (horsegpt.foal_watch_level(breeding_id) > 0);
create policy foal_alarms_select on horsegpt.foal_alarms for select to authenticated using (horsegpt.foal_watch_level(breeding_id) > 0 and (raised_by is null or not horsegpt.blocked_either(raised_by)));
revoke all on horsegpt.foal_watch_people, horsegpt.foal_alarms, horsegpt_lockbox.foal_devices from public, anon, authenticated;
grant select on horsegpt.foal_watch_people, horsegpt.foal_alarms to authenticated;
grant select, insert, update, delete on horsegpt.foal_watch_people, horsegpt.foal_alarms to service_role;
revoke all on function horsegpt.blocks_between(uuid, uuid), horsegpt.foal_watch_all(uuid), horsegpt.foal_watch_who(uuid, uuid), horsegpt.foal_watch_level(uuid), horsegpt.foal_watch_add(uuid, uuid), horsegpt.foal_watch_remove(uuid, uuid), horsegpt.foal_watch_tell(uuid, text, text, text, uuid), horsegpt.foal_alarm_start(uuid, text, uuid, text), horsegpt.foal_alarm_raise(uuid, text),
  horsegpt.foal_alarm_take(uuid), horsegpt.foal_alarm_end(uuid, text), horsegpt.foal_device(uuid, boolean, boolean), horsegpt.foal_device_call(text, boolean), horsegpt.my_foal_watches(uuid) from public, anon, authenticated;
grant execute on function horsegpt.foal_watch_level(uuid), horsegpt.foal_watch_add(uuid, uuid), horsegpt.foal_watch_remove(uuid, uuid), horsegpt.foal_alarm_raise(uuid, text), horsegpt.foal_alarm_take(uuid), horsegpt.foal_alarm_end(uuid, text),
  horsegpt.foal_device(uuid, boolean, boolean), horsegpt.my_foal_watches(uuid) to authenticated;
grant execute on function horsegpt.foal_device_call(text, boolean) to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('foal_watch_people', 'id', '{id}', 'document_artifact', 'foal_watch_person', null, null, 'user_id', 'created_by', true, false, 'Somebody on a mare''s foal watch'),
  ('foal_alarms', 'id', '{id}', 'post_media_content', 'foal_alarm', null, null, 'raised_by', 'created_by', true, false, 'A foaling alarm')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select t.name || '__part_of', p.source_app, p.source_event, t.node, p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, t.words, t.name, 'id', '{breeding_id}', p.to_table
  from core.graph_pathways p cross join (values ('foal_watch_people', 'document_artifact', 'A watcher is part of a breeding'), ('foal_alarms', 'post_media_content', 'An alarm is part of a breeding')) t (name, node, words)
 where p.pathway_key = 'stallion_semen_log__part_of'
on conflict (pathway_key) do nothing;
create trigger foal_watch_people_node after insert or delete or update of breeding_id, user_id on horsegpt.foal_watch_people for each row execute function core.sync_node_trigger();
create trigger foal_alarms_node after insert or delete or update of breeding_id, raised_by on horsegpt.foal_alarms for each row execute function core.sync_node_trigger();
