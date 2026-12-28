-- Undoes 20261226215400. Check-ins stay; live links are lost and the older fixed limits come back.
CREATE OR REPLACE FUNCTION "horsegpt"."safety_start"("p_expected_back" timestamp with time zone, "p_watchers" "uuid"[], "p_animal" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := (select auth.uid()); w uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_expected_back is null or p_expected_back <= now() or p_expected_back > now() + interval '2 days' then
    raise exception 'HG_TIME: pick a time back within the next 2 days' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_watchers), 0) not between 1 and 10 then
    raise exception 'HG_WATCHERS: pick 1 to 10 people' using errcode = '22023';
  end if;
  foreach w in array p_watchers loop
    if w = v_me or not horsegpt._active(w) or exists (select 1 from horsegpt.blocks b where b.blocker = w and b.blocked = v_me) then
      raise exception 'HG_WATCHERS: pick members who can be told' using errcode = '22023';
    end if;
  end loop;
  insert into horsegpt_lockbox.safety_checkins (user_id, animal_id, expected_back_at, watcher_ids)
  values (v_me, p_animal, p_expected_back, p_watchers) returning id into v_id;
  return v_id;
end $$;
CREATE OR REPLACE FUNCTION "horsegpt_lockbox"."safety_tick"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare n int;
begin
  with o as (
    update horsegpt_lockbox.safety_checkins set status = 'overdue', alerted_at = now()
     where status = 'active' and expected_back_at < now()
    returning id, user_id, watcher_ids)
  insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status, marked_due_at)
  select w, 'safety', ch, o.id,
         left((select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = o.user_id)
              || ' is not back from their ride yet', 300), now(), 'due', now()
  from o cross join unnest(o.watcher_ids) w cross join (values ('app'), ('email')) v(ch)
  where ch = 'app' or coalesce((select p.email from horsegpt.care_notification_prefs p where p.user_id = w and p.kind = 'safety'), true)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."safety_watching"() RETURNS TABLE("id" "uuid", "rider_name" "text", "animal_name" "text", "expected_back_at" timestamp with time zone, "status" "text", "last_lat" double precision, "last_lng" double precision, "last_seen_at" timestamp with time zone, "started_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select c.id, a.first_name || ' ' || left(a.last_name, 1) || '.',
         (select coalesce(an.barn_name, an.name) from horsegpt.animals an where an.id = c.animal_id),
         c.expected_back_at, c.status,
         case when c.status in ('active', 'overdue', 'alert') then c.last_lat end,
         case when c.status in ('active', 'overdue', 'alert') then c.last_lng end,
         c.last_seen_at, c.started_at
  from horsegpt_lockbox.safety_checkins c join horsegpt.accounts a on a.user_id = c.user_id
  where (select auth.uid()) = any (c.watcher_ids) and horsegpt.is_member()
    and c.started_at > now() - interval '2 days'
  order by c.started_at desc;
$$;
drop function if exists horsegpt.live_links_watching();
drop function if exists horsegpt.live_link_read(text);
drop function if exists horsegpt.live_link_stop();
drop function if exists horsegpt.live_link_ping(double precision, double precision, integer);
drop function if exists horsegpt.live_link_start(uuid);
drop function if exists horsegpt.safety_extend(uuid, timestamptz);
drop function if exists horsegpt._parents_of(uuid);
drop table if exists horsegpt.ride_live_links;
delete from core.node_sources where home_table in ('ride_live_links');
