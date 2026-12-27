-- Undo of 20261225180600_horsegpt_events_requests_money.sql. Put the older web version back first. Requests, credit and office payments made since are lost; the money book keeps its lines.
delete from core.node_sources where home_table in ('entry_requests', 'event_credits', 'event_office_payments');
drop trigger if exists entries_office_charge on horsegpt.entries;
drop trigger if exists entries_paid_how_already on horsegpt.entries;
drop trigger if exists entries_request_back on horsegpt.entries;
drop trigger if exists entry_extras_keep on horsegpt.entry_extras;
drop trigger if exists event_payments_refunded on horsegpt.event_payments;
drop function if exists horsegpt.event_payment_refunded();
drop function if exists horsegpt.office_take_payment(uuid, uuid, bigint, text, text);
drop function if exists horsegpt.event_owed_list(uuid);
drop function if exists horsegpt.event_credit_use(uuid);
drop function if exists horsegpt.event_credit_left(uuid);
drop function if exists horsegpt.entry_requests_list(uuid);
drop function if exists horsegpt.entry_request_answer(uuid, boolean, jsonb);
drop function if exists horsegpt.entry_request(uuid, text, jsonb);
drop function if exists horsegpt.entry_request_do(uuid);
drop function if exists horsegpt.entry_card_back(uuid);
drop function if exists horsegpt.entry_already_paid();
drop function if exists horsegpt.entry_back_in();
drop function if exists horsegpt.entry_words_ok(uuid, uuid);
drop function if exists horsegpt.entry_extras_keep();
drop function if exists horsegpt.entry_office_charge();
drop function if exists horsegpt.event_office_charge(uuid, uuid);
drop function if exists horsegpt.event_settle(uuid, uuid);
create or replace function horsegpt.event_owed_by(p_event uuid, p_user uuid)
returns table (total_cents bigint, paid_cents bigint, payments integer) language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(n.fee_cents) from horsegpt.entries n where n.event_id = p_event and n.entrant_id = p_user and n.status not in ('scratched', 'cancelled')), 0)::bigint
       + coalesce((select sum(x.qty * x.price_cents) from horsegpt.entry_extras x where x.event_id = p_event and x.entrant_id = p_user), 0)::bigint
       + coalesce((select sum(b.qty * x.price_cents * case when x.per_night then greatest(1, b.depart_on - b.arrive_on) else 1 end)
                     from horsegpt.stall_bookings b join horsegpt.event_extras x on x.id = b.event_extra_id where b.event_id = p_event and b.owner_id = p_user and b.status <> 'cancelled'), 0)::bigint,
         coalesce((select sum(p.amount_cents) from horsegpt.event_payments p where p.event_id = p_event and p.payer_id = p_user and p.status = 'paid'), 0)::bigint
       + coalesce((select sum(n.fee_cents) from horsegpt.entries n where n.event_id = p_event and n.entrant_id = p_user and n.paid_how = 'office' and n.status not in ('scratched', 'cancelled')), 0)::bigint,
         (select count(*)::int from horsegpt.event_payments p where p.event_id = p_event and p.payer_id = p_user and p.status = 'paid');
$$;
drop table if exists horsegpt.event_office_payments;
drop table if exists horsegpt.event_credits;
drop table if exists horsegpt.entry_requests;
