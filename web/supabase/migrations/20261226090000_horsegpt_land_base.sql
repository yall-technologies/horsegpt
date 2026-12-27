-- Shared by the seven land and ranch apps: who may use a row that belongs to a member or a farm, a daily limit on saves, and due dates that show in Today and the calendar.

create function horsegpt.land_can(p_owner uuid, p_farm uuid, p_need text) returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (p_owner = (select auth.uid()) or (p_farm is not null and horsegpt.barn_can(p_farm, p_need)));
$$;
revoke all on function horsegpt.land_can(uuid, uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.land_can(uuid, uuid, text) to authenticated, service_role;

create table horsegpt.land_day_counts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  setting_key text not null,
  saved integer not null default 0,
  unique (owner_id, setting_key, day)
);
alter table horsegpt.land_day_counts enable row level security;
alter table horsegpt.land_day_counts force row level security;
create policy land_day_counts_see on horsegpt.land_day_counts for select to authenticated using (owner_id = (select auth.uid()));
revoke all on horsegpt.land_day_counts from public, anon, authenticated;
grant select on horsegpt.land_day_counts to authenticated;
grant all on horsegpt.land_day_counts to service_role;
create trigger land_day_counts_node after delete on horsegpt.land_day_counts for each row execute function core.sync_node_trigger();

-- The writer stays the writer, a row can only be put under a farm its writer may edit, and one member can't save more than Admin allows in a day.

create function horsegpt.land_row_guard() returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_key text := coalesce(tg_argv[0], ''); v_max integer; v_now integer;
        v_farm uuid := (to_jsonb(new) ->> 'farm_id')::uuid;
begin
  new.updated_at := now();
  -- Only land_owner_gone turns this on, for the moment it hands a household to the next adult.
  if tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.land_hand_on', true), '') <> 'on' then new.owner_id := old.owner_id; end if;
  if v_me is null then return new; end if;
  if v_farm is not null and (tg_op = 'INSERT' or v_farm is distinct from (to_jsonb(old) ->> 'farm_id')::uuid)
     and not horsegpt.barn_can(v_farm, 'edit') then
    raise exception 'HG_NOT_YOURS: you can only save this under a farm you help run' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and v_key <> '' then
    v_max := horsegpt.setting_int(v_key);
    if v_max is null then raise exception 'HG_OFF: the daily limit is missing' using errcode = '22023'; end if;
    insert into horsegpt.land_day_counts as c (owner_id, setting_key, saved) values (v_me, v_key, 1)
      on conflict (owner_id, setting_key, day) do update set saved = c.saved + 1 returning saved into v_now;
    if v_now > v_max then raise exception 'HG_RATE_LIMIT: % a day', v_max using errcode = '22023'; end if;
  end if;
  return new;
end;
$$;
revoke all on function horsegpt.land_row_guard() from public, anon, authenticated;

-- Whether either of two members has blocked the other, whoever is asking.

create function horsegpt.land_blocked(p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.blocks b where (b.blocker = p_a and b.blocked = p_b) or (b.blocker = p_b and b.blocked = p_a));
$$;
revoke all on function horsegpt.land_blocked(uuid, uuid) from public, anon, authenticated;

-- One open calendar item for a row with a due date. Only the row owner's own item counts, so one a member made up about someone else's row is never filled in. It moves when the date moves, closes when the row closes, and goes when the row goes.

create function horsegpt.land_due_sync() returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
        v_id uuid := (r ->> 'id')::uuid; v_due date := (r ->> tg_argv[1])::date; v_closed boolean := coalesce(r ->> tg_argv[2], '') <> '';
        v_open uuid; v_tz text := coalesce(nullif(r ->> 'tz', ''), 'America/Chicago'); v_at timestamptz;
        v_title text := left(btrim(tg_argv[5] || ' ' || coalesce(r ->> tg_argv[0], '')), 200);
        v_farm uuid := case when tg_argv[4] = 'shared' then (r ->> 'farm_id')::uuid end;
begin
  select c.id into v_open from horsegpt.calendar_events c
   where c.source_table = tg_table_name and c.source_id = v_id and c.status = 'open' and c.created_by = (r ->> 'owner_id')::uuid order by c.starts_at limit 1;
  if v_open is not null and v_closed and tg_op <> 'DELETE' then
    update horsegpt.calendar_events set status = 'done', done_at = now(), done_by = (select auth.uid()) where id = v_open;
  elsif v_open is not null and (v_due is null or tg_op = 'DELETE') then
    delete from horsegpt.calendar_events where id = v_open;
  elsif v_due is not null and not v_closed and tg_op <> 'DELETE' then
    v_at := v_due::timestamp at time zone v_tz;
    if v_open is null then
      insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, tz, visibility, source_table, source_id)
      values ((r ->> 'owner_id')::uuid, v_farm, tg_argv[3], 'due', v_title, v_at, true, v_tz, tg_argv[4], tg_table_name, v_id);
    else
      update horsegpt.calendar_events set title = v_title, starts_at = v_at, tz = v_tz, barn_id = v_farm
       where id = v_open and (title, starts_at, tz, barn_id) is distinct from (v_title, v_at, v_tz, v_farm);
    end if;
  end if;
  return null;
end;
$$;
revoke all on function horsegpt.land_due_sync() from public, anon, authenticated;

-- A member found by their @name, only when neither has blocked the other.

create function horsegpt.land_member_by_handle(p_handle text) returns uuid language sql stable security definer set search_path = '' as $$
  select h.target_id from horsegpt.handles h
   where horsegpt.is_member() and h.target_kind = 'member' and h.handle = lower(regexp_replace(btrim(p_handle), '^@', ''))
     and horsegpt.account_active(h.target_id) and not horsegpt.blocked_either(h.target_id);
$$;
revoke all on function horsegpt.land_member_by_handle(text) from public, anon, authenticated;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('app_acrebook', true, false, 'AcreBook: land on a map, leases, rent, tax dates and land value. Off hides the screens and keeps every saved row.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('app_hayfield', true, false, 'HayField: fields, jobs, hay, grazing and water. Off hides the screens and keeps every saved row.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('app_homestead', true, false, 'Homestead: a household shared lists, meals, chores, dates and rides. Off hides the screens and keeps every saved row.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('app_ranchwatch', true, false, 'RanchWatch: tanks, fences, gates, power and fuel with one alert list. Off hides the screens and keeps every saved row.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('app_barnpets', true, false, 'BarnPets: dogs, cats and small animals, their care, sitters and lost pets. Off hides the screens and keeps every saved row.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('app_safehaven', true, false, 'SafeHaven: a rescue office, retirement board and private help requests. Off hides the screens and keeps every saved row.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('app_open_ag', true, false, 'Open Ag circles: sharing checked finds with people who have the code. Off hides the circles and keeps every saved row.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('ranch_gadget_posts', false, false, 'Lets a member own gadget send readings to RanchWatch with its own key. Off refuses every gadget; readings typed by hand still work.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('ranch_quiet_timer', false, false, 'A timed job looks for RanchWatch devices that stopped reading and tells their owners. Turn it on only when the job is in the schedule: the device page then promises to tell the member.');

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values ('ai_land_tools', false, false, 'Lets the chat read and add to the land and ranch apps. Off until a real AI answer test passes.');

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('land_day_counts', 'id', '{id}', 'document_artifact', 'land_day_count', null, null, 'owner_id', 'belongs_to', true, true, 'How many rows a member saved in one app in one day')
  on conflict (home_table) do nothing;
