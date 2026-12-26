-- Undo of 20261226010300_horsegpt_office_money.sql. Put the older web version back first.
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
