-- Undo of 20261225180100_horsegpt_events_outside.sql. Put the older web version back first.
drop trigger if exists events_venue on horsegpt.events;
delete from core.node_sources where home_table in ('event_sources', 'event_venues', 'event_not_same');
CREATE OR REPLACE FUNCTION horsegpt.guard_events()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() and (select count(*) from horsegpt.events e
        where e.owner_id = new.owner_id and e.created_at > now() - interval '1 day') >= horsegpt.setting_int('new_events_per_day', 20) then
      raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('new_events_per_day', 20) using errcode = '54000';
    end if;
  else
    if new.owner_id is distinct from old.owner_id
       and not (new.owner_id is null and not exists (select 1 from auth.users u where u.id = old.owner_id)) then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if old.status = 'draft' and new.status <> 'draft' and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
       and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
      raise exception 'Only an admin can hide or show this' using errcode = '42501';
    end if;
  end if;
  return new;
end $function$;
drop function if exists horsegpt.event_name_key(text);
drop function if exists horsegpt.event_name_blocked(text);
drop function if exists horsegpt.event_link_venue();
drop function if exists horsegpt.event_names_recheck();
drop function if exists horsegpt.event_source_due(text);
drop function if exists horsegpt.event_source_done(text, integer, integer, text);
drop function if exists horsegpt.events_take_in(text, jsonb);
drop function if exists horsegpt.event_places_wanted(integer);
drop function if exists horsegpt.event_place_found(text, text, numeric, numeric);
drop function if exists horsegpt.event_miles(numeric, numeric, numeric, numeric);
drop function if exists horsegpt.events_find(jsonb);
drop function if exists horsegpt.event_of_group(uuid, text);
drop function if exists horsegpt.event_copies(text, date, text, uuid);
drop function if exists horsegpt.admin_event_copies(integer);
drop function if exists horsegpt.admin_event_same(uuid, uuid, boolean);
drop function if exists horsegpt.admin_event_source_set(text, boolean);
drop function if exists horsegpt.event_moved_to(text);
-- Events read from sources go with the source fields: they can't be told apart without them.
select set_config('horsegpt.allow_hide', 'on', false);
delete from horsegpt.events e where e.source_key is not null and e.owner_id is null and not exists (select 1 from horsegpt.entries n where n.event_id = e.id) and not exists (select 1 from horsegpt.event_staff s where s.event_id = e.id);
update horsegpt.events set hidden_at = null where (is_test or same_as is not null) and hidden_by is null;
select set_config('horsegpt.allow_hide', 'off', false);
drop index if exists horsegpt.events_dates_idx;
alter table horsegpt.events drop column if exists source_key, drop column if exists source_ref, drop column if exists source_url, drop column if exists source_seen_at, drop column if exists producer_name, drop column if exists address, drop column if exists enter_how, drop column if exists facts, drop column if exists is_test, drop column if exists corrected, drop column if exists same_as, drop column if exists place_looked_at, drop column if exists venue_id, drop column if exists cover, drop column if exists ground;
drop table if exists horsegpt.event_not_same;
drop table if exists horsegpt.event_venues;
drop table if exists horsegpt.event_sources;
