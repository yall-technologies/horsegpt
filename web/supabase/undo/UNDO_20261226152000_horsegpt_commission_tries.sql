-- Undo for 20261226152000_horsegpt_commission_tries.sql. Put the older sender (commission-events) back first.
-- No message is lost: parked ones stay in Failed jobs. Goes back to the four older functions; parked first-line messages count as given up again.
drop trigger if exists commission_run_again on core.event_dlq;
update horsegpt.outbound_events set tries = 20 where delivered_at is null and dead_lettered_at is not null and tries < 20;

create or replace function horsegpt.lane4_outbox_batch(p_limit integer)
returns setof horsegpt.lane4_outbox
language plpgsql volatile security definer set search_path = '' as $$
begin
  return query
    select o.* from horsegpt.lane4_outbox o
     where o.status = 'pending'
     order by o.seq
     limit greatest(p_limit, 1);
end $$;
create or replace function horsegpt.lane4_outbox_result(p_id uuid, p_ok boolean, p_error text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_ok then
    update horsegpt.lane4_outbox set status = 'sent' where id = p_id;
  else
    update horsegpt.lane4_outbox set status = 'dead' where id = p_id;
    insert into core.event_dlq (dedupe_key, payload, error, status)
    values ('lane4-outbox-' || p_id::text, jsonb_build_object('outbox_id', p_id), coalesce(p_error, 'send failed'), 'open')
    on conflict (dedupe_key) do nothing;
  end if;
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."service_outbound_batch"("p_limit" integer DEFAULT 50) RETURNS TABLE("id" "uuid", "seq" bigint, "kind" "text", "payload" "jsonb", "occurred_at" timestamp with time zone, "tries" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  return query
    with due as (
      select e.id from horsegpt.outbound_events e
      where e.delivered_at is null and e.next_try_at <= now() and e.tries < 20
      order by e.seq limit greatest(1, least(coalesce(p_limit, 50), 500)) for update skip locked)
    update horsegpt.outbound_events e
       set tries = e.tries + 1, sent_at = now(),
           next_try_at = now() + make_interval(mins => least(1440, (power(2, least(e.tries, 11)))::int))
     from due where e.id = due.id
    returning e.id, e.seq, e.kind, e.payload, e.occurred_at, e.tries;
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."service_outbound_result"("p_id" "uuid", "p_ok" boolean, "p_error" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  update horsegpt.outbound_events
     set delivered_at = case when p_ok then now() else delivered_at end,
         last_error = case when p_ok then null else left(p_error, 1000) end
   where id = p_id and delivered_at is null;
$$;

drop function if exists horsegpt.commission_run_again();
drop function if exists horsegpt.lane4_outbox_wait(uuid, text);
drop function if exists horsegpt.commission_park_spent();
drop function if exists horsegpt.commission_park(text, jsonb, integer, text);
drop function if exists horsegpt.commission_wait(integer);
alter table horsegpt.lane4_outbox drop column if exists last_error, drop column if exists next_try_at, drop column if exists tries;
delete from horsegpt.setting_definitions where key = 'commission_send_tries';
delete from horsegpt.system_settings where key = 'commission_send_tries';
