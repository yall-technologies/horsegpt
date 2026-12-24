-- Payment notices: a gift is counted by the server when Stripe says it was paid, and staff can see and resend
-- every notice that failed. Undo: supabase/undo/UNDO_20261224214000_horsegpt_payment_notices.sql

-- 1. The server counts a gift, from Stripe's own notice or from the thank-you page. Safe to call twice.
alter table horsegpt.fundraiser_donations add column payment_intent text check (payment_intent ~ '^pi_[A-Za-z0-9_]{4,80}$');
create unique index fundraiser_donations_payment_intent_key on horsegpt.fundraiser_donations (payment_intent);
create function horsegpt.donation_confirm(p_donation uuid, p_session text, p_amount integer, p_intent text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_d horsegpt.fundraiser_donations; v_f horsegpt.fundraisers; v_admin uuid;
begin
  select * into v_d from horsegpt.fundraiser_donations d where d.id = p_donation for update;
  if not found then raise exception 'HG_NOT_FOUND: no such gift' using errcode = '22023'; end if;
  if v_d.stripe_session is distinct from p_session and v_d.stripe_session is not null then
    raise exception 'HG_WRONG_SESSION: this payment is for another gift' using errcode = '22023';
  end if;
  if v_d.amount_cents is distinct from p_amount then
    raise exception 'HG_WRONG_AMOUNT: paid % for a gift of %', p_amount, v_d.amount_cents using errcode = '22023';
  end if;
  if p_intent is not null and v_d.payment_intent is null then
    update horsegpt.fundraiser_donations set payment_intent = p_intent where id = v_d.id;
  end if;
  if v_d.status not in ('pending', 'failed') then return v_d.fundraiser_id; end if;
  update horsegpt.fundraiser_donations set status = 'paid', paid_at = now(), stripe_session = p_session where id = v_d.id;
  select * into v_f from horsegpt.fundraisers f where f.id = v_d.fundraiser_id;
  select p.owner_id into v_admin from horsegpt.profiles p where p.id = v_f.profile_id;
  perform horsegpt.notify(v_admin, 'account', 'donation', 'New gift to ' || v_f.title,
    case when v_d.show_name then horsegpt.community_name(v_d.donor_id) else 'Someone' end || ' gave $' || (v_d.amount_cents / 100)::text,
    '/community/fundraisers/' || v_f.id, case when v_d.show_name then v_d.donor_id else null end, 'fundraiser', v_f.id);
  return v_d.fundraiser_id;
end $$;
revoke all on function horsegpt.donation_confirm(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function horsegpt.donation_confirm(uuid, text, integer, text) to service_role;
drop function horsegpt.donation_confirm(uuid, text);

-- 2. Every payment notice that failed, for staff. Plan, ticket and gift notices never showed up anywhere before.
create function horsegpt.admin_failed_notices() returns table (event_id text, kind text, problem text, tries integer, sent_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  return query select e.event_id, e.type, e.error, e.attempts, to_timestamp(e.stripe_created)
    from horsegpt_lockbox.stripe_events e
   where e.handled_at is null and e.result = 'error' and not e.livemode
   order by e.stripe_created desc limit 50;
end $$;
revoke all on function horsegpt.admin_failed_notices() from public, anon;
grant execute on function horsegpt.admin_failed_notices() to authenticated;

-- 3. A notice settled outside the plan books (a gift, a ticket) is closed here, so it leaves the failed list.
create function horsegpt.svc_notice_settled(p_event text, p_result text) returns void
language sql security definer set search_path = '' as $$
  update horsegpt_lockbox.stripe_events set handled_at = now(), result = left(p_result, 80), error = null
   where event_id = p_event and handled_at is null;
$$;
revoke all on function horsegpt.svc_notice_settled(text, text) from public, anon, authenticated;
grant execute on function horsegpt.svc_notice_settled(text, text) to service_role;

-- 3b. Any notice the app could not finish is kept with the reason, and staff get an alert.
create function horsegpt.svc_notice_failed(p_event jsonb, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id text := p_event ->> 'id';
begin
  insert into horsegpt_lockbox.stripe_events as e (event_id, type, livemode, stripe_created, payload, attempts, result, error)
  values (v_id, left(p_event ->> 'type', 80), false, (p_event ->> 'created')::bigint, p_event, 1, 'error', left(p_error, 500))
  on conflict (event_id) do update set attempts = e.attempts + 1, result = 'error', error = excluded.error
   where e.handled_at is null;
  perform horsegpt.raise_alert('webhook_failed', v_id, 'A Stripe notice could not be applied: ' || left(p_error, 300));
end $$;
revoke all on function horsegpt.svc_notice_failed(jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.svc_notice_failed(jsonb, text) to service_role;

-- 3c. The server could never write its list of used payment keys, so a repeated tap was not caught by it.
grant select, insert, update, delete on horsegpt.idempotency_keys to service_role;

-- 4. Resending from Admin is written in the log with its reason.
create function horsegpt.admin_log_notice_resend(p_event text, p_result text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_BAD_VALUE: reason' using errcode = '22023'; end if;
  perform horsegpt.audit_write('billing.notice_resend', 'stripe_event', p_event, null, jsonb_build_object('result', left(p_result, 200)), btrim(p_reason));
end $$;
revoke all on function horsegpt.admin_log_notice_resend(text, text, text) from public, anon;
grant execute on function horsegpt.admin_log_notice_resend(text, text, text) to authenticated;

-- 5. "Retry" used to mark the notice as just arrived, which made the app skip it as a repeat. Now it stays failed until it works.
CREATE OR REPLACE FUNCTION horsegpt.studio_retry_webhook(p_id uuid, p_reason text)
 RETURNS horsegpt.webhook_events
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_row horsegpt.webhook_events;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can retry a webhook' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  update horsegpt.webhook_events
     set status = 'failed', next_retry_at = now()
   where id = p_id
   returning * into v_row;
  if v_row.id is null then
    raise exception 'HG_NOT_FOUND: webhook' using errcode = '22023';
  end if;
  perform horsegpt.audit_write('studio.webhook_retry', 'webhook_event', v_row.id::text, null,
    jsonb_build_object('status', v_row.status), btrim(p_reason));
  return v_row;
end $function$;

-- 6. Marking a queued job replayed puts it back in line; before, only the label changed.
CREATE OR REPLACE FUNCTION horsegpt.graph_replay_dlq(p_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  -- The app sends a payment notice again first and calls this only when that worked. A queued job goes back in line here.
  update horsegpt.lane4_outbox o set status = 'pending'
    from core.event_dlq d
   where d.dlq_uuid = p_id and o.status = 'dead' and o.id::text = d.payload ->> 'outbox_id';
  update core.event_dlq set status = 'replayed' where dlq_uuid = p_id;
  perform horsegpt.audit_write('graph.dlq_replay', 'event_dlq', p_id::text, null,
    jsonb_build_object('status', 'replayed'), coalesce(p_reason, 'replay'));
  return p_id;
end $function$;
