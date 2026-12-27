-- Undo of 20261226203300_horsegpt_office_money.sql. Put the older web version back first.
CREATE OR REPLACE FUNCTION horsegpt.result_correct(p_result uuid, p_changes jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r horsegpt.results%rowtype; v_id uuid;
begin
  select * into r from horsegpt.results where id = p_result for update;
  if not found or not horsegpt.can_run_event(r.event_id) then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  if r.status not in ('unofficial', 'official', 'corrected') then raise exception 'HG_BAD_STATUS: this row is closed' using errcode = '22023'; end if;
  update horsegpt.results set status = 'superseded', client_uuid = null where id = p_result;
  insert into horsegpt.results (event_id, class_id, upload_id, data_source_id, entry_id, division, go_round, place, tie_count, time_seconds,
    time_text, score, points, money_cents, no_time_code, back_number, run_order, horse_name, animal_id, registry_horse_id, rider_name,
    rider_profile_id, owner_name, status, rider_opt_in, corrected_from, recorded_by)
  values (r.event_id, r.class_id, r.upload_id, r.data_source_id, r.entry_id,
    case when p_changes ? 'division' then p_changes ->> 'division' else r.division end,
    r.go_round,
    case when p_changes ? 'place' then (p_changes ->> 'place')::int else r.place end,
    case when p_changes ? 'tie_count' then (p_changes ->> 'tie_count')::int else r.tie_count end,
    case when p_changes ? 'time_seconds' then (p_changes ->> 'time_seconds')::numeric else r.time_seconds end,
    case when p_changes ? 'time_text' then p_changes ->> 'time_text' else r.time_text end,
    case when p_changes ? 'score' then (p_changes ->> 'score')::numeric else r.score end,
    case when p_changes ? 'points' then (p_changes ->> 'points')::numeric else r.points end,
    case when p_changes ? 'money_cents' then (p_changes ->> 'money_cents')::bigint else r.money_cents end,
    case when p_changes ? 'no_time_code' then p_changes ->> 'no_time_code' else r.no_time_code end,
    r.back_number, r.run_order,
    case when p_changes ? 'horse_name' then p_changes ->> 'horse_name' else r.horse_name end,
    r.animal_id, r.registry_horse_id,
    case when p_changes ? 'rider_name' then p_changes ->> 'rider_name' else r.rider_name end,
    r.rider_profile_id, r.owner_name, 'corrected', r.rider_opt_in, r.id, (select auth.uid()))
  returning id into v_id;
  insert into horsegpt.result_payouts (result_id, payee_role, payee_name, payee_profile_id, amount_cents)
  select v_id, rp.payee_role, rp.payee_name, rp.payee_profile_id,
         case when rp.payee_role = 'rider' and p_changes ? 'money_cents' then (p_changes ->> 'money_cents')::bigint else rp.amount_cents end
  from horsegpt.result_payouts rp where rp.result_id = p_result;
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.producer_event_report(p_event uuid)
 RETURNS TABLE(class_id uuid, class_name text, entries integer, scratched integer, riders integer, fees_cents bigint, purse_cents bigint, paid_out_cents bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  return query
    select c.id, c.name,
           (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status = 'scratched'),
           (select count(distinct coalesce(en.rider_profile_id::text, en.entrant_id::text))::int from horsegpt.entries en
             where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select coalesce(sum(en.fee_cents), 0)::bigint from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
           (select p.purse_cents from horsegpt.payout_calc(
              (select count(*)::int from horsegpt.entries en where en.class_id = c.id and en.status not in ('scratched', 'cancelled')),
              c.entry_fee_cents, c.office_fee_cents, c.added_money_cents, coalesce(c.payback_pct, 100)) p),
           (select coalesce(sum(r.money_cents), 0)::bigint from horsegpt.results r where r.class_id = c.id and r.status in ('official', 'corrected'))
    from horsegpt.classes c where c.event_id = p_event order by c.sort, c.name;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.producer_season_report(p_year integer)
 RETURNS TABLE(event_id uuid, event_name text, starts_on date, entries integer, riders integer, fees_cents bigint, paid_out_cents bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select e.id, e.name, e.starts_on,
         (select count(*)::int from horsegpt.entries en where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select count(distinct coalesce(en.rider_profile_id::text, en.entrant_id::text))::int from horsegpt.entries en
           where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select coalesce(sum(en.fee_cents), 0)::bigint from horsegpt.entries en where en.event_id = e.id and en.status not in ('scratched', 'cancelled')),
         (select coalesce(sum(r.money_cents), 0)::bigint from horsegpt.results r where r.event_id = e.id and r.status in ('official', 'corrected'))
  from horsegpt.events e
  where extract(year from e.starts_on) = p_year and horsegpt.can_run_event(e.id)
  order by e.starts_on;
$function$;
delete from core.node_sources where home_table in ('payout_checks');
drop table if exists horsegpt.payout_checks;
drop function if exists horsegpt.payee_key(uuid,text);
drop function if exists horsegpt.payouts_due(uuid);
drop function if exists horsegpt.payout_pay(uuid,text,bigint,text,text,uuid);
drop function if exists horsegpt.payout_check_set(uuid,text,text);
drop function if exists horsegpt.event_settlement(uuid);
drop function if exists horsegpt.payout_tax_list(integer);
