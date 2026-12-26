-- Undo of 20261225180500_horsegpt_events_who_can_enter.sql. Put the older web version back first.
drop trigger if exists entries_guard_fits on horsegpt.entries;
drop function if exists horsegpt.entry_fits_class();
drop function if exists horsegpt.event_words_key();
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
alter table horsegpt.entries drop column if exists rider_age, drop column if exists horse_reg_number, drop column if exists horse_registered, drop column if exists words_key;
alter table horsegpt.classes drop column if exists registered_only, drop column if exists registry, drop column if exists min_horse_age, drop column if exists max_horse_age;
delete from horsegpt.setting_definitions where app_id = 'events-entries' and key in ('event_covers', 'event_grounds', 'event_groups', 'event_registries', 'event_enter_words', 'event_card_fee_percent', 'event_card_fee_cents', 'event_requests_per_day', 'event_find_confidence', 'event_find_searches', 'event_find_per_run', 'event_timer_reads_max', 'event_timer_longest_seconds', 'event_timers_per_event', 'event_clips_max', 'event_follows_max');
delete from horsegpt.system_settings where key in ('event_covers', 'event_grounds', 'event_groups', 'event_registries', 'event_enter_words', 'event_card_fee_percent', 'event_card_fee_cents', 'event_requests_per_day', 'event_find_confidence', 'event_find_searches', 'event_find_per_run', 'event_timer_reads_max', 'event_timer_longest_seconds', 'event_timers_per_event', 'event_clips_max', 'event_follows_max');
delete from horsegpt.feature_flags where key in ('event_finds_chat', 'event_finds_job', 'event_timers', 'event_timer_saves', 'event_requests', 'event_clips');
