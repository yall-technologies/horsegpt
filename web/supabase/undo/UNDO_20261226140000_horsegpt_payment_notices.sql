-- Undo for 20261226140000_horsegpt_payment_notices.sql
drop function horsegpt.svc_gift_paid(uuid, text, integer, text);
alter table horsegpt.fundraiser_donations drop column payment_intent;
drop function horsegpt.admin_failed_notices();
drop function horsegpt.svc_notice_settled(text, text);
drop function horsegpt.svc_notice_failed(jsonb, text);
revoke select, insert, update, delete on horsegpt.idempotency_keys from service_role;
drop function horsegpt.admin_log_notice_resend(text, text, text);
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
delete from horsegpt.feature_flags where key = 'notice_resend';
delete from horsegpt.setting_definitions where key in ('failed_notices_rows', 'stripe_answer_seconds', 'stripe_tries', 'stripe_retry_pause_ms');
delete from horsegpt.system_settings where key in ('failed_notices_rows', 'stripe_answer_seconds', 'stripe_tries', 'stripe_retry_pause_ms');
