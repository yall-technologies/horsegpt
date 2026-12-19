-- Undo for migrations/20261219073100_horsegpt_statbook_public_runs.sql (StatBook public by default). Removes only what
-- that file added. Runs keep every row; their old visibility column already holds the matching value (the trigger kept
-- it in step), so old code reads them as before. Members read every app_runs column again, as on main.

drop function if exists horsegpt.set_rider_name_choice(uuid, boolean);
drop function if exists horsegpt.results_parent_of(uuid);
drop table if exists horsegpt.result_rider_prefs;
drop function if exists horsegpt.results_public_view(text);
drop function if exists horsegpt.set_result_event_page(uuid, text, text, boolean);
drop table if exists horsegpt.result_event_pages;
drop policy if exists app_runs_public_read on horsegpt.app_runs;
drop function if exists horsegpt.rider_shown(uuid, text);
drop function if exists horsegpt.rider_wants_initials(uuid);
revoke select on horsegpt.app_runs from anon;
drop function if exists horsegpt.run_public_ok(uuid, uuid, uuid);
drop policy if exists app_runs_audience_guard on horsegpt.app_runs;
-- Money lines back to the body on main (reads the fee from app_runs again).
CREATE OR REPLACE FUNCTION "horsegpt"."money_lines"("p_animal" "uuid" DEFAULT NULL::"uuid", "p_rider_profile" "uuid" DEFAULT NULL::"uuid", "p_year" integer DEFAULT NULL::integer) RETURNS TABLE("kind" "text", "on_date" "date", "label" "text", "amount_cents" bigint, "source" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  with en as (
    select en.*, ev.starts_on, ev.name ev_name, c.name class_name from horsegpt.entries en
    join horsegpt.events ev on ev.id = en.event_id join horsegpt.classes c on c.id = en.class_id
    where en.status in ('entered', 'paid', 'checked_in')
      and ((p_animal is not null and en.animal_id = p_animal) or (p_rider_profile is not null and en.rider_profile_id = p_rider_profile))
      and (p_year is null or extract(year from ev.starts_on) = p_year))
  select 'fee', en.starts_on, en.ev_name || ' - ' || en.class_name, -en.fee_cents, 'entry' from en where en.fee_cents > 0
  union all
  select 'fee', en.starts_on, en.ev_name || ' - extra', -(x.qty * x.price_cents), 'entry_extra'
  from en join horsegpt.entry_extras x on x.entry_id = en.id
  union all
  select 'fee', ar.run_on, coalesce(ar.event_name, 'Run') || coalesce(' - ' || ar.class_name, ''), -ar.entry_fee_cents, 'added_by_rider'
  from horsegpt.app_runs ar
  where ar.entry_fee_cents > 0 and (p_year is null or extract(year from ar.run_on) = p_year)
    and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile))
  union all
  select 'winning', e.starts_on, e.name || ' - ' || c.name, r.money_cents, coalesce(d.name, 'HorseGPT data')
  from horsegpt.results r join horsegpt.events e on e.id = r.event_id join horsegpt.classes c on c.id = r.class_id
  left join horsegpt.data_sources d on d.id = r.data_source_id
  where r.status in ('official', 'corrected') and r.money_cents > 0 and (p_year is null or extract(year from e.starts_on) = p_year)
    and ((p_animal is not null and r.animal_id = p_animal) or (p_rider_profile is not null and r.rider_profile_id = p_rider_profile))
  union all
  select 'winning', ar.run_on, coalesce(ar.event_name, 'Run') || coalesce(' - ' || ar.class_name, ''), ar.money_cents, 'added_by_rider'
  from horsegpt.app_runs ar
  where ar.money_cents > 0 and ar.matched_result_id is null and (p_year is null or extract(year from ar.run_on) = p_year)
    and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile))
  order by 2, 1;
$$;


drop function if exists horsegpt.my_run_fees();
grant select on horsegpt.app_runs to authenticated;
drop trigger if exists app_runs_audience_sync on horsegpt.app_runs;
drop function if exists horsegpt.app_runs_sync_audience();
alter table horsegpt.app_runs alter column visibility set default 'private';
drop function if exists horsegpt.run_visibility_default();
alter table horsegpt.app_runs drop column if exists audience;
