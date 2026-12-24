-- One number follows a visit from the site into the database (SAAS-169).
-- The site sends its request number as a header; rows written while answering it save that number by themselves.
-- The private question log is left out on purpose: it must not lead back to a member.
-- Undo: supabase/undo/UNDO_20261224191000_horsegpt_request_id.sql

create or replace function horsegpt.request_id()
returns uuid language plpgsql stable set search_path = '' as $$
declare v text;
begin
  v := nullif(current_setting('request.headers', true), '')::json ->> 'x-request-id';
  if v ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return v::uuid; end if;
  return null;
exception when others then
  return null;  -- a bad header never stops a save
end $$;
revoke all on function horsegpt.request_id() from public, anon;
grant execute on function horsegpt.request_id() to authenticated, service_role;

alter table horsegpt.audit_log add column if not exists request_id uuid;
alter table horsegpt.audit_log alter column request_id set default horsegpt.request_id();
alter table horsegpt.webhook_events add column if not exists request_id uuid;
alter table horsegpt.webhook_events alter column request_id set default horsegpt.request_id();
alter table horsegpt.outbound_events add column if not exists request_id uuid;
alter table horsegpt.outbound_events alter column request_id set default horsegpt.request_id();
alter table horsegpt_lockbox.stripe_events add column if not exists request_id uuid;
alter table horsegpt_lockbox.stripe_events alter column request_id set default horsegpt.request_id();
