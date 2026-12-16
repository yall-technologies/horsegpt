-- yalls_id read-only window for other Yalls apps (Yalls Affiliates spec Dec 15 + Kinnon's rules Dec 16 02:38Z).
-- * yalls_id = the HorseGPT APP login uuid (auth.users.id), for now (Kinnon 02:33Z). uuids and member_no never change.
-- * Schema yalls_id holds VIEWS ONLY. It is NOT added to the Data API, anon/authenticated get nothing,
--   only the login role yalls_id_reader can SELECT (its password is set later from 1Password, never in SQL files).
-- * yalls_id.events shows only ids, money amounts and dates: each payload is cut down to an allow-list of keys.
--   No names, emails, birthdays, kids' info or free-text reasons. Under-13 riders have no login, so they are never
--   in members or events.
-- * Events: kind 'paid' becomes 'sale_paid' (spec name); sale_paid/refund carry gross/fee/tax/net, plan, invoice id,
--   Stripe id (dedupe key), test_mode. New: account_status_changed. inviter_corrected now carries who changed it.
-- * Sign-up and invites are not changed.
-- * horsegpt.identity_links (made 02:31Z) is dropped: with yalls_id = login uuid it is not needed.
--
-- UNDO (in this order):
--   drop schema yalls_id cascade;
--   drop owned by yalls_id_reader; drop role yalls_id_reader;
--   drop trigger if exists accounts_emit_status on horsegpt.accounts; drop function if exists horsegpt.emit_account_status();
--   then re-run 20261216200000_horsegpt_affiliate_events.sql (puts back identity_links, 'paid', and the old payloads).

-- 1. Event kinds (outbox has no 'paid' rows yet; the live check before applying confirms 0 rows)
alter table horsegpt.outbound_events drop constraint if exists outbound_events_kind_check;
alter table horsegpt.outbound_events add constraint outbound_events_kind_check check (kind in (
  'invite_sent', 'invite_opened', 'invite_accepted', 'joined', 'sale_paid', 'refund', 'chargeback',
  'inviter_corrected', 'account_status_changed'));

-- 2. Payload: yalls_id names (the login uuid), no identity_links
create or replace function horsegpt.affiliate_payload(p_invite uuid, p_inviter uuid, p_invitee uuid, p_extra jsonb default '{}'::jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'schema_version', 2,
    'source_app', 'horsegpt',
    'invite_id', p_invite,
    'inviter_yalls_id', p_inviter,
    'inviter_member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_inviter),
    'yalls_id', p_invitee,
    'member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_invitee)
  )) || (coalesce(p_extra, '{}'::jsonb) - 'email' - 'card' - 'name' - 'first_name' - 'last_name' - 'reason');
$$;

drop trigger if exists accounts_identity_link on horsegpt.accounts;
drop function if exists horsegpt.make_identity_link();
drop table if exists horsegpt.identity_links;

-- 3. Money events with the spec's fields
create or replace function horsegpt.emit_sale_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_inviter uuid; v_invite uuid; v_kind text; v_inv horsegpt.invoices%rowtype; v_test boolean;
begin
  v_kind := case new.kind when 'sale' then 'sale_paid' else new.kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = new.account_id;
  select * into v_inv from horsegpt.invoices i where i.id = new.invoice_id;
  -- The webhook refuses live-mode Stripe events today, so this is true until the 'stripe_live_mode' setting is on.
  v_test := not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'stripe_live_mode'), false);
  perform horsegpt.emit_event(v_kind, v_kind || ':' || new.stripe_ref,
    horsegpt.affiliate_payload(v_invite, v_inviter, new.account_id, jsonb_build_object(
      'gross_cents', case when new.kind = 'sale' then coalesce(v_inv.gross_cents, new.amount_cents) else new.amount_cents end,
      'fee_cents', case when new.kind = 'sale' then v_inv.fee_cents end,
      'tax_cents', case when new.kind = 'sale' then v_inv.tax_cents end,
      'net_cents', case when new.kind = 'sale' then v_inv.net_cents end,
      'currency', new.currency, 'plan', new.plan_slug,
      'invoice_id', new.invoice_id, 'stripe_invoice_id', v_inv.stripe_invoice_id,
      'stripe_id', new.stripe_ref, 'test_mode', v_test)), new.occurred_at);
  return null;
end $$;

create or replace function horsegpt.service_emit_billing_event(p_kind text, p_external_id text, p_user uuid,
  p_amount_cents bigint, p_currency text default 'usd', p_occurred timestamptz default now(), p_extra jsonb default '{}'::jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_kind text; v_inviter uuid; v_invite uuid;
begin
  if p_kind not in ('sale', 'sale_paid', 'paid', 'refund', 'chargeback') then raise exception 'Unknown billing event' using errcode = '22023'; end if;
  if char_length(coalesce(p_external_id, '')) < 3 then raise exception 'External id required' using errcode = '22023'; end if;
  v_kind := case when p_kind in ('sale', 'paid') then 'sale_paid' else p_kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = p_user;
  return horsegpt.emit_event(v_kind, v_kind || ':' || p_external_id,
    horsegpt.affiliate_payload(v_invite, v_inviter, p_user,
      jsonb_build_object('stripe_id', p_external_id, 'gross_cents', p_amount_cents,
                         'currency', lower(coalesce(p_currency, 'usd'))) || coalesce(p_extra, '{}'::jsonb)),
    p_occurred);
end $$;

-- 4. inviter_corrected: old/new inviter and who changed it (the free-text reason stays inside HorseGPT)
create or replace function horsegpt.emit_inviter_corrected()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.emit_event('inviter_corrected', 'inviter_corrected:' || new.id,
    horsegpt.affiliate_payload(null, new.new_inviter, new.user_id, jsonb_build_object(
      'old_inviter_yalls_id', new.old_inviter, 'new_inviter_yalls_id', new.new_inviter,
      'changed_by_yalls_id', new.corrected_by)), new.corrected_at);
  return null;
end $$;

-- 5. account_status_changed (active / frozen / banned)
create or replace function horsegpt.emit_account_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    perform horsegpt.emit_event('account_status_changed',
      'account_status_changed:' || new.user_id || ':' || extract(epoch from clock_timestamp())::text,
      horsegpt.affiliate_payload(null, null, new.user_id, jsonb_build_object('old_status', old.status, 'new_status', new.status)),
      now());
  end if;
  return null;
end $$;
drop trigger if exists accounts_emit_status on horsegpt.accounts;
create trigger accounts_emit_status after update of status on horsegpt.accounts
  for each row execute function horsegpt.emit_account_status();
revoke all on function horsegpt.emit_account_status() from public, anon, authenticated;

-- 6. The window: schema yalls_id, views only
create schema if not exists yalls_id;
revoke all on schema yalls_id from public, anon, authenticated;
comment on schema yalls_id is 'Read-only window for other Yalls apps. Views only. Only yalls_id_reader may read. Not in the Data API.';

create or replace view yalls_id.members with (security_barrier = true) as
  select a.user_id as yalls_id, a.member_no, a.invited_by as inviter_yalls_id, a.invite_id, a.status, a.created_at
  from horsegpt.accounts a;

create or replace view yalls_id.events with (security_barrier = true) as
  select e.seq, e.kind, e.dedupe_key,
         coalesce((select jsonb_object_agg(k.key, k.value) from jsonb_each(e.payload) k
                   where k.key in ('schema_version', 'source_app', 'invite_id', 'yalls_id', 'member_no',
                                   'inviter_yalls_id', 'inviter_member_no', 'old_inviter_yalls_id', 'new_inviter_yalls_id',
                                   'changed_by_yalls_id', 'old_status', 'new_status', 'channel', 'expires_at',
                                   'gross_cents', 'fee_cents', 'tax_cents', 'net_cents', 'currency', 'plan',
                                   'invoice_id', 'stripe_invoice_id', 'stripe_id', 'test_mode')), '{}'::jsonb) as payload,
         e.occurred_at
  from horsegpt.outbound_events e;

revoke all on all tables in schema yalls_id from public, anon, authenticated;

-- 7. Reader role: no login until Kinnon's 1Password step sets a password (outside this file)
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'yalls_id_reader') then
    create role yalls_id_reader nologin noinherit nocreatedb nocreaterole;
  end if;
end $$;
grant usage on schema yalls_id to yalls_id_reader;
grant select on yalls_id.members, yalls_id.events to yalls_id_reader;
alter role yalls_id_reader set search_path = yalls_id;
alter role yalls_id_reader set statement_timeout = '30s';
