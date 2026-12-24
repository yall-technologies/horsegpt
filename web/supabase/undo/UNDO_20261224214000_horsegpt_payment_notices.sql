-- Undo for 20261224214000_horsegpt_payment_notices.sql
drop function horsegpt.donation_confirm(uuid, text, integer, text);
alter table horsegpt.fundraiser_donations drop column payment_intent;
drop function horsegpt.admin_failed_notices();
drop function horsegpt.svc_notice_settled(text, text);
drop function horsegpt.svc_notice_failed(jsonb, text);
revoke select, insert, update, delete on horsegpt.idempotency_keys from service_role;
drop function horsegpt.admin_log_notice_resend(text, text, text);
CREATE OR REPLACE FUNCTION horsegpt.donation_confirm(p_donation uuid, p_session text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_d horsegpt.fundraiser_donations; v_f horsegpt.fundraisers; v_admin uuid;
begin
  select * into v_d from horsegpt.fundraiser_donations d
  where d.id = p_donation and d.donor_id = (select auth.uid()) and d.stripe_session = p_session;
  if not found then raise exception 'HG_NOT_FOUND: no such gift' using errcode = '22023'; end if;
  if v_d.status = 'paid' then return v_d.fundraiser_id; end if;
  update horsegpt.fundraiser_donations set status = 'paid', paid_at = now() where id = v_d.id;
  select * into v_f from horsegpt.fundraisers f where f.id = v_d.fundraiser_id;
  select p.owner_id into v_admin from horsegpt.profiles p where p.id = v_f.profile_id;
  perform horsegpt.notify(v_admin, 'account', 'donation', 'New gift to ' || v_f.title,
    case when v_d.show_name then horsegpt.community_name(v_d.donor_id) else 'Someone' end || ' gave $' || (v_d.amount_cents / 100)::text,
    '/community/fundraisers/' || v_f.id, case when v_d.show_name then v_d.donor_id else null end, 'fundraiser', v_f.id);
  return v_d.fundraiser_id;
end $function$
;
revoke all on function horsegpt.donation_confirm(uuid, text) from public, anon;
grant execute on function horsegpt.donation_confirm(uuid, text) to authenticated, service_role;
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
     set status = 'received', next_retry_at = now(), attempts = attempts + 1
   where id = p_id
   returning * into v_row;
  if v_row.id is null then
    raise exception 'HG_NOT_FOUND: webhook' using errcode = '22023';
  end if;
  perform horsegpt.audit_write('studio.webhook_retry', 'webhook_event', v_row.id::text, null,
    jsonb_build_object('status', v_row.status), btrim(p_reason));
  return v_row;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.graph_replay_dlq(p_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  update core.event_dlq set status = 'replayed' where dlq_uuid = p_id;
  perform horsegpt.audit_write('graph.dlq_replay', 'event_dlq', p_id::text, null,
    jsonb_build_object('status', 'replayed'), coalesce(p_reason, 'replay'));
  return p_id;
end $function$;
