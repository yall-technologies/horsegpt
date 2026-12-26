-- Undoes 20261226020400. Check-ins stay; live links are lost and the older fixed limits come back.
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
drop function if exists horsegpt.live_link_read(text);
drop function if exists horsegpt.live_link_stop();
drop function if exists horsegpt.live_link_ping(double precision, double precision, integer);
drop function if exists horsegpt.live_link_start(uuid);
drop function if exists horsegpt.safety_extend(uuid, timestamptz);
drop function if exists horsegpt._parents_of(uuid);
drop table if exists horsegpt.ride_live_links;
delete from core.node_sources where home_table in ('ride_live_links');
