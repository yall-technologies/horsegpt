-- HorseGPT -> Yalls Affiliates: shared-login-ready ids + invite and sale events (Kinnon, Dec 16 02:28Z).
-- 1. Events carry user uuids (the Supabase login id) and invite ids only. No names, emails or card data.
--    Kinds: invite_sent, invite_opened, invite_accepted, joined, paid, refund, chargeback, inviter_corrected.
--    Picks (logged): invite_accepted = the invite was used at sign-up (login made); joined = the member finished
--    profile setup (accounts.setup_done_at first set). paid/refund/chargeback come from horsegpt.sale_events
--    (the Stripe webhook writes those), so every Stripe sale or refund now reaches the outbox automatically.
-- 2. horsegpt.identity_links: one row per HorseGPT login, ready to hold the shared Yalls ID when it exists.
--    Written by the server only; a member can read their own row.
-- 3. horsegpt.service_affiliate_events_since(after_seq, limit): pull API (server key only), in order, so
--    Yalls Affiliates can either pull, or receive pushes from the commission-events edge function.
-- Outbox had 0 rows when this was written (checked live 02:29Z), so the kind list is replaced, not migrated.
--
-- UNDO:
--   drop function if exists horsegpt.service_affiliate_events_since(bigint, int);
--   drop trigger if exists sale_events_emit on horsegpt.sale_events; drop function if exists horsegpt.emit_sale_event();
--   drop trigger if exists accounts_emit_joined on horsegpt.accounts; drop function if exists horsegpt.emit_joined();
--   drop trigger if exists invite_links_emit_insert on horsegpt.invite_links;
--   drop trigger if exists accounts_identity_link on horsegpt.accounts; drop function if exists horsegpt.make_identity_link();
--   drop table if exists horsegpt.identity_links;
--   then re-run section 6 of 20261216140000_horsegpt_profiles_social.sql (old kinds + old emit functions).

-- ---------------------------------------------------------------------------
-- 1. Event kinds and a standard payload
-- ---------------------------------------------------------------------------
alter table horsegpt.outbound_events drop constraint if exists outbound_events_kind_check;
alter table horsegpt.outbound_events add constraint outbound_events_kind_check check (kind in (
  'invite_sent', 'invite_opened', 'invite_accepted', 'joined', 'paid', 'refund', 'chargeback', 'inviter_corrected'));

-- ---------------------------------------------------------------------------
-- 2. Shared-login link (Yalls ID)
-- ---------------------------------------------------------------------------
create table if not exists horsegpt.identity_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  yalls_id text unique check (yalls_id is null or char_length(yalls_id) between 3 and 200),
  provider text not null default 'horsegpt' check (provider in ('horsegpt', 'yalls_id')),
  linked_at timestamptz,
  created_at timestamptz not null default now()
);
comment on table horsegpt.identity_links is
  'One row per HorseGPT login. yalls_id is filled when the shared Yalls ID login exists; HorseGPT user ids (auth.users uuid) never change.';
alter table horsegpt.identity_links enable row level security;
alter table horsegpt.identity_links force row level security;
revoke all on horsegpt.identity_links from anon, authenticated;
grant select on horsegpt.identity_links to authenticated;
grant select, insert, update on horsegpt.identity_links to service_role;
create policy identity_links_own_read on horsegpt.identity_links for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

-- Standard body for every event: ids only. schema_version lets Yalls Affiliates read old and new shapes.
create or replace function horsegpt.affiliate_payload(p_invite uuid, p_inviter uuid, p_invitee uuid, p_extra jsonb default '{}'::jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'schema_version', 1,
    'source_app', 'horsegpt',
    'invite_id', p_invite,
    'inviter_user_id', p_inviter,
    'inviter_member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_inviter),
    'inviter_yalls_id', (select l.yalls_id from horsegpt.identity_links l where l.user_id = p_inviter),
    'invitee_user_id', p_invitee,
    'invitee_member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_invitee),
    'invitee_yalls_id', (select l.yalls_id from horsegpt.identity_links l where l.user_id = p_invitee)
  )) || (coalesce(p_extra, '{}'::jsonb) - 'email' - 'card' - 'name' - 'first_name' - 'last_name');
$$;

create or replace function horsegpt.make_identity_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.identity_links (user_id) values (new.user_id) on conflict (user_id) do nothing;
  return null;
end $$;
drop trigger if exists accounts_identity_link on horsegpt.accounts;
create trigger accounts_identity_link after insert on horsegpt.accounts
  for each row execute function horsegpt.make_identity_link();
insert into horsegpt.identity_links (user_id) select a.user_id from horsegpt.accounts a on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Invite events: sent (on make or later send), opened, accepted
-- ---------------------------------------------------------------------------
create or replace function horsegpt.emit_invite_events()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.sent_at is not null and (tg_op = 'INSERT' or old.sent_at is null) then
    perform horsegpt.emit_event('invite_sent', 'invite_sent:' || new.id,
      horsegpt.affiliate_payload(new.id, new.created_by, null, jsonb_build_object('channel', new.channel,
        'expires_at', new.expires_at)), new.sent_at);
  end if;
  if new.opened_at is not null and (tg_op = 'INSERT' or old.opened_at is null) then
    perform horsegpt.emit_event('invite_opened', 'invite_opened:' || new.id,
      horsegpt.affiliate_payload(new.id, new.created_by, null), new.opened_at);
  end if;
  if new.used_at is not null and new.used_by is not null and (tg_op = 'INSERT' or old.used_at is null) then
    perform horsegpt.emit_event('invite_accepted', 'invite_accepted:' || new.id,
      horsegpt.affiliate_payload(new.id, new.created_by, new.used_by), new.used_at);
  end if;
  return null;
end $$;
drop trigger if exists invite_links_emit on horsegpt.invite_links;
create trigger invite_links_emit after update on horsegpt.invite_links
  for each row execute function horsegpt.emit_invite_events();
drop trigger if exists invite_links_emit_insert on horsegpt.invite_links;
create trigger invite_links_emit_insert after insert on horsegpt.invite_links
  for each row execute function horsegpt.emit_invite_events();

-- account_made is replaced by invite_accepted (above) and joined (below).
drop trigger if exists accounts_emit_made on horsegpt.accounts;
drop function if exists horsegpt.emit_account_made();

create or replace function horsegpt.emit_joined()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.setup_done_at is not null and (tg_op = 'INSERT' or old.setup_done_at is null) then
    perform horsegpt.emit_event('joined', 'joined:' || new.user_id,
      horsegpt.affiliate_payload(new.invite_id, new.invited_by, new.user_id), new.setup_done_at);
  end if;
  return null;
end $$;
drop trigger if exists accounts_emit_joined on horsegpt.accounts;
create trigger accounts_emit_joined after insert or update of setup_done_at on horsegpt.accounts
  for each row execute function horsegpt.emit_joined();

create or replace function horsegpt.emit_inviter_corrected()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.emit_event('inviter_corrected', 'inviter_corrected:' || new.id,
    horsegpt.affiliate_payload(null, new.new_inviter, new.user_id,
      jsonb_build_object('old_inviter_user_id', new.old_inviter)), new.corrected_at);
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Money events: every sale_events row (written by the Stripe webhook) goes to the outbox
-- ---------------------------------------------------------------------------
create or replace function horsegpt.emit_sale_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_inviter uuid; v_invite uuid; v_kind text;
begin
  v_kind := case new.kind when 'sale' then 'paid' else new.kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = new.account_id;
  perform horsegpt.emit_event(v_kind, v_kind || ':' || new.stripe_ref,
    horsegpt.affiliate_payload(v_invite, v_inviter, new.account_id, jsonb_build_object(
      'amount_cents', new.amount_cents, 'currency', new.currency, 'plan_slug', new.plan_slug,
      'external_ref', new.stripe_ref, 'sale_event_id', new.id)), new.occurred_at);
  return null;
end $$;
drop trigger if exists sale_events_emit on horsegpt.sale_events;
create trigger sale_events_emit after insert on horsegpt.sale_events
  for each row execute function horsegpt.emit_sale_event();

-- Kept for callers that already use it; 'sale' is sent as 'paid'.
create or replace function horsegpt.service_emit_billing_event(p_kind text, p_external_id text, p_user uuid,
  p_amount_cents bigint, p_currency text default 'usd', p_occurred timestamptz default now(), p_extra jsonb default '{}'::jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_kind text; v_inviter uuid; v_invite uuid;
begin
  if p_kind not in ('sale', 'paid', 'refund', 'chargeback') then raise exception 'Unknown billing event' using errcode = '22023'; end if;
  if char_length(coalesce(p_external_id, '')) < 3 then raise exception 'External id required' using errcode = '22023'; end if;
  v_kind := case p_kind when 'sale' then 'paid' else p_kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = p_user;
  return horsegpt.emit_event(v_kind, v_kind || ':' || p_external_id,
    horsegpt.affiliate_payload(v_invite, v_inviter, p_user,
      jsonb_build_object('external_ref', p_external_id, 'amount_cents', p_amount_cents,
                         'currency', lower(coalesce(p_currency, 'usd'))) || coalesce(p_extra, '{}'::jsonb)),
    p_occurred);
end $$;

-- ---------------------------------------------------------------------------
-- 5. Pull API for Yalls Affiliates (server key only), in order, from a cursor
-- ---------------------------------------------------------------------------
create or replace function horsegpt.service_affiliate_events_since(p_after_seq bigint default 0, p_limit int default 500)
returns table (seq bigint, event_id uuid, kind text, occurred_at timestamptz, payload jsonb)
language sql stable security definer set search_path = '' as $$
  select e.seq, e.id, e.kind, e.occurred_at, e.payload from horsegpt.outbound_events e
  where e.seq > coalesce(p_after_seq, 0)
  order by e.seq limit greatest(1, least(coalesce(p_limit, 500), 1000));
$$;

-- ---------------------------------------------------------------------------
-- 6. Access: server only for every function above (trigger functions run as definer)
-- ---------------------------------------------------------------------------
revoke all on function horsegpt.affiliate_payload(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function horsegpt.make_identity_link() from public, anon, authenticated;
revoke all on function horsegpt.emit_invite_events() from public, anon, authenticated;
revoke all on function horsegpt.emit_joined() from public, anon, authenticated;
revoke all on function horsegpt.emit_inviter_corrected() from public, anon, authenticated;
revoke all on function horsegpt.emit_sale_event() from public, anon, authenticated;
revoke all on function horsegpt.service_emit_billing_event(text, text, uuid, bigint, text, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function horsegpt.service_affiliate_events_since(bigint, int) from public, anon, authenticated;
grant execute on function horsegpt.service_emit_billing_event(text, text, uuid, bigint, text, timestamptz, jsonb) to service_role;
grant execute on function horsegpt.service_affiliate_events_since(bigint, int) to service_role;
