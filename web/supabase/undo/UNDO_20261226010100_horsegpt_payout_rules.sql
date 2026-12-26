-- Undo of 20261226010100_horsegpt_payout_rules.sql. Put the older web version back first.
-- Extra rounds and side pots made with this app stay as ordinary classes.
drop trigger if exists classes_rework on horsegpt.classes;
drop trigger if exists entries_runs_follow on horsegpt.entries;
CREATE OR REPLACE FUNCTION horsegpt.class_purse(p_class uuid)
 RETURNS TABLE(entries integer, gross_cents bigint, office_cents bigint, added_cents bigint, purse_cents bigint, nbha_rule_ok boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare c horsegpt.classes%rowtype; v_n int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select count(*)::int into v_n from horsegpt.entries en where en.class_id = p_class and en.status not in ('scratched', 'cancelled');
  return query
    select v_n, p.gross_cents, p.office_cents, c.added_money_cents, p.purse_cents,
           case when c.entry_fee_cents > 0 then horsegpt.payout_rule_ok_nbha(
             100.0 * (c.entry_fee_cents - least(c.office_fee_cents, c.entry_fee_cents)) / c.entry_fee_cents,
             100.0 * least(c.office_fee_cents, c.entry_fee_cents) / c.entry_fee_cents, c.added_money_cents) end
    from horsegpt.payout_calc(v_n, c.entry_fee_cents, c.office_fee_cents, c.added_money_cents, coalesce(c.payback_pct, 100)) p;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.class_finalize(p_class uuid, p_official boolean DEFAULT true)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c horsegpt.classes%rowtype; v_fast numeric; v_n int; v_scored int;
begin
  select * into c from horsegpt.classes where id = p_class for update;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select min(r.time_seconds) into v_fast from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
  update horsegpt.results r set division = null, place = null, tie_count = 1
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and (r.time_seconds is null or r.no_time_code is not null);
  -- Judged classes (reining, cutting, cow horse, pleasure, ...): no times, only scores. One division, highest score wins,
  -- equal scores tie and share the money for the places they cover.
  select count(*) into v_scored from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.score is not null and r.no_time_code is null;
  if v_fast is null and v_scored > 0 then
    update horsegpt.results r set division = '1D'
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.score is not null and r.no_time_code is null;
    with ranked as (
      select r.id, rank() over (order by r.score desc) pl, count(*) over (partition by r.score) tc
      from horsegpt.results r
      where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.division = '1D')
    update horsegpt.results r set place = ranked.pl, tie_count = ranked.tc from ranked where ranked.id = r.id;
    insert into horsegpt.class_divisions (class_id, division, sort, cutoff_seconds, entries_count)
    values (p_class, '1D', 1, null, v_scored)
    on conflict (class_id, division) do update set cutoff_seconds = null, entries_count = excluded.entries_count;
    update horsegpt.results r
       set money_cents = coalesce((
         select floor(d.purse_cents * (select coalesce(sum(p), 0) from unnest(d.payout_pcts[r.place : r.place + r.tie_count - 1]) p)
                      / 100.0 / r.tie_count)::bigint
         from horsegpt.class_divisions d
         where d.class_id = r.class_id and d.division = r.division and d.purse_cents is not null), r.money_cents)
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.place is not null;
  end if;
  if v_fast is not null then
    update horsegpt.results r
       set division = least(c.division_count, 1 + floor((r.time_seconds - v_fast) / c.d_split)::int) || 'D'
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.time_seconds is not null and r.no_time_code is null;
    with ranked as (
      select r.id, rank() over (partition by r.division order by r.time_seconds) pl,
             count(*) over (partition by r.division, r.time_seconds) tc
      from horsegpt.results r
      where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.division is not null)
    update horsegpt.results r set place = ranked.pl, tie_count = ranked.tc from ranked where ranked.id = r.id;
    insert into horsegpt.class_divisions (class_id, division, sort, cutoff_seconds, entries_count)
    select p_class, d.division, row_number() over (order by d.starts_at_seconds), d.starts_at_seconds,
           (select count(*) from horsegpt.results r where r.class_id = p_class and r.division = d.division
              and r.status in ('unofficial', 'official', 'corrected'))
    from horsegpt.d_cutoffs(v_fast, c.division_count, c.d_split) d
    on conflict (class_id, division) do update set cutoff_seconds = excluded.cutoff_seconds, entries_count = excluded.entries_count;
    -- money from the division purse and place percentages; tied places share the combined money
    update horsegpt.results r
       set money_cents = coalesce((
         select floor(d.purse_cents * (select coalesce(sum(p), 0) from unnest(d.payout_pcts[r.place : r.place + r.tie_count - 1]) p)
                      / 100.0 / r.tie_count)::bigint
         from horsegpt.class_divisions d
         where d.class_id = r.class_id and d.division = r.division and d.purse_cents is not null), r.money_cents)
     where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.place is not null;
  end if;
  delete from horsegpt.result_payouts rp using horsegpt.results r
   where rp.result_id = r.id and r.class_id = p_class and rp.payee_role = 'rider' and r.status in ('unofficial', 'official', 'corrected');
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select r.id, 'rider', r.rider_name, r.rider_profile_id, r.money_cents from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.money_cents > 0;
  if p_official then
    update horsegpt.results r set status = 'official', as_of = current_date where r.class_id = p_class and r.status = 'unofficial';
  end if;
  update horsegpt.classes set status = case when p_official then 'final' else 'results_in' end where id = p_class;
  select count(*) into v_n from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected');
  return v_n;
end $function$;
delete from core.node_sources where home_table in ('payout_rules', 'class_payees');
drop table if exists horsegpt.class_payees;
alter table horsegpt.classes drop column if exists payout_rule_id;
drop table if exists horsegpt.payout_rules;
alter table horsegpt.classes drop column if exists payout_by, drop column if exists gaps, drop column if exists added_split, drop column if exists unfilled, drop column if exists rides_on, drop column if exists rides_as, drop column if exists parent_share_pct, drop column if exists round_no, drop column if exists needs_rework;
alter table horsegpt.entries drop column if exists from_entry_id;
alter table horsegpt.results drop column if exists prize_rank;
drop function if exists horsegpt.payout_rule_save(uuid,jsonb,text);
drop function if exists horsegpt.entry_rider_key(uuid,text,uuid);
drop function if exists horsegpt.entry_horse_key(uuid,text,text);
drop function if exists horsegpt.class_live_entries(uuid);
drop function if exists horsegpt.class_flag_rework(uuid,boolean);
drop function if exists horsegpt.class_change_rework();
drop function if exists horsegpt.entry_runs_follow();
drop function if exists horsegpt.class_payouts_sync(uuid,uuid);
drop function if exists horsegpt.class_own_purse(uuid);
drop function if exists horsegpt.class_pays(uuid);
drop function if exists horsegpt.class_payout_plan(uuid,uuid);
drop function if exists horsegpt.class_cutoffs(uuid,numeric);
drop function if exists horsegpt.class_pull_runs(uuid);
drop function if exists horsegpt.class_tie_roll(uuid,text,integer);
drop function if exists horsegpt.class_payees_save(uuid,jsonb);
drop function if exists horsegpt.payout_name_save(uuid,text);
drop function if exists horsegpt.class_add_round(uuid,jsonb);
drop function if exists horsegpt.class_ride_enter(uuid,uuid[]);
