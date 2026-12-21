-- Lane 4: commission-events batch door for the (seq, dedupe_key) outbox. Additive.
-- Undo: supabase/undo/UNDO_20261221040700_horsegpt_lane4_outbox_batch.sql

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

revoke all on function horsegpt.lane4_outbox_batch(integer) from public, anon, authenticated;
revoke all on function horsegpt.lane4_outbox_result(uuid, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.lane4_outbox_batch(integer) to service_role;
grant execute on function horsegpt.lane4_outbox_result(uuid, boolean, text) to service_role;
