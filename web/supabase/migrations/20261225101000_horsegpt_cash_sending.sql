-- Yalls Cash: sending money to a member. OFF: the new switch cash_money_on starts off and no payment partner is connected.
-- The money itself sits with the payment partner. We keep a copy of the balance the partner tells us and never make one up.
-- A send is written down first, the partner is asked, and only the partner's yes finishes it. A no gives the request back.
-- Undo: web/supabase/undo/UNDO_20261225101000_horsegpt_cash_sending.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('cash_money_on', false, true, 'Members can send real money in Yalls Cash. Needs a connected payment partner and the attorney''s yes first. Off: requests and splits still work, nothing can be sent.')
on conflict (key) do nothing;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('cash_send_max_cents', '50000'::jsonb, false, true, 'The most a member can send in one payment, in cents (50000 = $500).', 'integer', 100, 10000000, null, false, 'Largest payment', 'Yalls Cash', 'cents'),
  ('cash_send_day_max_cents', '100000'::jsonb, false, true, 'The most a member can send in 24 hours, in cents (100000 = $1,000).', 'integer', 100, 10000000, null, false, 'Sent in a day', 'Yalls Cash', 'cents'),
  ('cash_send_age', '18'::jsonb, false, true, 'How old both people must be for money to be sent. The planned payment partner takes no one under 18.', 'integer', 13, 18, null, false, 'Age to send or get money', 'Yalls Cash', 'years old'),
  ('cash_notice', '"Yalls Cash is not a bank account and is not FDIC insured."'::jsonb, false, true, 'The notice at the bottom of the wallet. Draft wording: the attorney has not approved it yet.', 'text', null, null, 400, false, 'Wallet notice', 'Yalls Cash', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('cash_send_max_cents', 'cash_send_day_max_cents', 'cash_send_age', 'cash_notice')
on conflict (key) do nothing;

alter table horsegpt.cash_wallets add column if not exists partner_account text;
alter table horsegpt.cash_wallets add column if not exists partner_balance_cents bigint check (partner_balance_cents >= 0);
alter table horsegpt.cash_wallets add column if not exists partner_balance_at timestamptz;
comment on column horsegpt.cash_wallets.partner_balance_cents is 'A copy of what the payment partner says this member has. Written only by the server after asking the partner. Empty: no account there yet.';
alter table horsegpt.cash_transfers add column if not exists note text;
alter table horsegpt.cash_transfers add column if not exists partner_ref text;
alter table horsegpt.cash_transfers add column if not exists finished_at timestamptz;
alter table horsegpt.cash_transfers add column if not exists failure text;
alter table horsegpt.cash_transfers add column if not exists accepted_at timestamptz;
comment on column horsegpt.cash_transfers.accepted_at is 'When cash_send accepted this payment. Only an accepted payment is paid or shown.';

create or replace function horsegpt.cash_old_enough(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select case when a.adult_on is not null then a.adult_on <= current_date + make_interval(years => 18 - s.age)
                               else not horsegpt.is_minor_account(p_user) end
    from horsegpt.accounts a, (select horsegpt.setting_int('cash_send_age') as age) s where a.user_id = p_user), false);
$$;
revoke all on function horsegpt.cash_old_enough(uuid) from public, anon, authenticated;

-- What a member can spend: the partner's number less what is already on its way out.
create or replace function horsegpt.cash_spendable(p_user uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select w.partner_balance_cents - coalesce((select sum(t.amount_cents) from horsegpt.cash_transfers t
                                              where t.from_owner_id = p_user and t.status = 'pending' and t.accepted_at is not null), 0)
    from horsegpt.cash_wallets w where w.owner_id = p_user and w.partner_account is not null;
$$;
revoke all on function horsegpt.cash_spendable(uuid) from public, anon, authenticated;

-- Writes a send down and sets the money aside. To pay a request, pass it and leave the person and amount empty.
create or replace function horsegpt.cash_send(p_handle text, p_cents integer, p_note text, p_request uuid, p_key text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me uuid := horsegpt.cash_caller();
  v_note text := horsegpt.cash_note(p_note);
  v_key text := v_me::text || ':' || btrim(coalesce(p_key, ''));
  v_cents integer := p_cents;
  v_to uuid;
  v_id uuid;
  v_why text;
  v_day bigint;
  v_have bigint;
  q horsegpt.cash_requests%rowtype;
begin
  if not coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'cash_money_on'), false) then
    raise exception 'HG_MONEY_OFF: sending money is not turned on' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_key, ''))) not between 8 and 100 then raise exception 'HG_IDEMPOTENCY_REQUIRED' using errcode = '22023'; end if;
  perform horsegpt.lane4_ensure_wallet();
  perform 1 from horsegpt.cash_wallets w where w.owner_id = v_me for update;
  select t.id into v_id from horsegpt.cash_transfers t where t.idempotency_key = v_key and t.accepted_at is not null;
  if v_id is not null then return v_id; end if;

  if p_request is not null then
    select * into q from horsegpt.cash_requests where id = p_request and payer_id = v_me for update;
    if q.id is null then raise exception 'HG_NOT_FOUND: request' using errcode = '22023'; end if;
    if q.status <> 'open' then raise exception 'HG_ALREADY_ANSWERED: %', q.status using errcode = '22023'; end if;
    if q.expires_at <= now() then raise exception 'HG_RAN_OUT' using errcode = '22023'; end if;
    v_to := q.asker_id; v_cents := q.amount_cents; v_note := q.note;
  else
    v_to := horsegpt.member_by_handle(p_handle);
  end if;
  if v_to is null then raise exception 'HG_NO_MEMBER: %', left(coalesce(p_handle, ''), 60) using errcode = '22023'; end if;
  v_why := horsegpt.dm_can_message(v_to);
  if v_why = 'self' then raise exception 'HG_SELF' using errcode = '22023'; end if;
  if v_why = 'youth_rule' then raise exception 'HG_YOUTH_RULE: %', left(coalesce(p_handle, ''), 60) using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_NO_MEMBER: %', left(coalesce(p_handle, ''), 60) using errcode = '22023'; end if;
  if not horsegpt.cash_old_enough(v_me) or not horsegpt.cash_old_enough(v_to) then
    raise exception 'HG_TOO_YOUNG: %', horsegpt.setting_int('cash_send_age') using errcode = '42501';
  end if;
  if v_cents is null or v_cents < 1 then raise exception 'HG_BAD_AMOUNT' using errcode = '22023'; end if;
  if v_cents > horsegpt.setting_int('cash_send_max_cents') then
    raise exception 'HG_TOO_MUCH: %', horsegpt.cash_dollars(horsegpt.setting_int('cash_send_max_cents')) using errcode = '22023';
  end if;
  select coalesce(sum(t.amount_cents), 0) into v_day from horsegpt.cash_transfers t
   where t.from_owner_id = v_me and t.accepted_at is not null and t.status <> 'failed' and t.created_at > now() - interval '1 day';
  if v_day + v_cents > horsegpt.setting_int('cash_send_day_max_cents') then
    raise exception 'HG_DAY_LIMIT: %', horsegpt.cash_dollars(horsegpt.setting_int('cash_send_day_max_cents')) using errcode = '54000';
  end if;
  if not exists (select 1 from horsegpt.cash_wallets w where w.owner_id = v_to and w.partner_account is not null) then
    raise exception 'HG_THEY_ARE_NOT_SET_UP' using errcode = '22023';
  end if;
  v_have := horsegpt.cash_spendable(v_me);
  if v_have is null then raise exception 'HG_NOT_SET_UP' using errcode = '22023'; end if;
  if v_have < v_cents then raise exception 'HG_SHORT: %', horsegpt.cash_dollars(v_have) using errcode = '22023'; end if;

  insert into horsegpt.cash_transfers (from_owner_id, to_owner_id, kind, amount_cents, note, idempotency_key, status, accepted_at)
  values (v_me, v_to, 'send', v_cents, v_note, v_key, 'pending', now()) returning id into v_id;
  if q.id is not null then update horsegpt.cash_requests set status = 'paying', transfer_id = v_id where id = q.id; end if;
  return v_id;
end $$;
revoke all on function horsegpt.cash_send(text, integer, text, uuid, text) from public, anon;
grant execute on function horsegpt.cash_send(text, integer, text, uuid, text) to authenticated;

-- The partner's answer. Only the server can give it, after asking the partner. The first answer stands.
create or replace function horsegpt.cash_send_finish(p_transfer uuid, p_paid boolean, p_ref text, p_why text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.cash_transfers%rowtype;
begin
  if p_paid is null or (p_paid and char_length(btrim(coalesce(p_ref, ''))) < 3) then
    raise exception 'HG_BAD_VALUE: the partner''s answer and its reference' using errcode = '22023';
  end if;
  select * into t from horsegpt.cash_transfers where id = p_transfer and accepted_at is not null for update;
  if t.id is null then raise exception 'HG_NOT_FOUND: payment' using errcode = '22023'; end if;
  if t.status <> 'pending' then return t.status; end if;
  update horsegpt.cash_transfers set status = case when p_paid then 'released' else 'failed' end, partner_ref = p_ref,
         finished_at = now(), failure = case when p_paid then null else left(coalesce(p_why, 'The payment partner said no'), 300) end
   where id = t.id;
  -- The receiver's balance is not touched here: the partner is asked for it when they open their wallet.
  if p_paid then
    perform horsegpt.lane4_post_ledger(t.id, 'wallet:' || t.from_owner_id::text, 'wallet:' || t.to_owner_id::text, t.amount_cents);
    update horsegpt.cash_wallets set partner_balance_cents = greatest(partner_balance_cents - t.amount_cents, 0) where owner_id = t.from_owner_id;
    update horsegpt.cash_requests set status = 'paid', answered_at = now() where transfer_id = t.id and status = 'paying';
    perform horsegpt.notify(t.to_owner_id, 'messages', 'cash_received', 'You got ' || horsegpt.cash_dollars(t.amount_cents), t.note, '/wallet', t.from_owner_id, 'cash_transfer', t.id);
    return 'released';
  end if;
  update horsegpt.cash_requests set status = 'open', transfer_id = null where transfer_id = t.id and status = 'paying';
  perform horsegpt.notify(t.from_owner_id, 'messages', 'cash_failed', 'Your payment of ' || horsegpt.cash_dollars(t.amount_cents) || ' didn''t go through', 'No money left your wallet.', '/wallet', null, 'cash_transfer', t.id);
  return 'failed';
end $$;
revoke all on function horsegpt.cash_send_finish(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function horsegpt.cash_send_finish(uuid, boolean, text, text) to service_role;

-- The balance the partner just told the server.
create or replace function horsegpt.cash_balance_save(p_user uuid, p_account text, p_cents bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if char_length(btrim(coalesce(p_account, ''))) < 3 or p_cents is null or p_cents < 0 then
    raise exception 'HG_BAD_VALUE: account and balance' using errcode = '22023';
  end if;
  update horsegpt.cash_wallets set partner_account = p_account, partner_balance_cents = p_cents, partner_balance_at = now() where owner_id = p_user;
end $$;
revoke all on function horsegpt.cash_balance_save(uuid, text, bigint) from public, anon, authenticated;
grant execute on function horsegpt.cash_balance_save(uuid, text, bigint) to service_role;

-- The two things the server reads to talk to the partner. The tables themselves stay closed to it.
create or replace function horsegpt.cash_account(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select w.partner_account from horsegpt.cash_wallets w where w.owner_id = p_user;
$$;
revoke all on function horsegpt.cash_account(uuid) from public, anon, authenticated;
grant execute on function horsegpt.cash_account(uuid) to service_role;

create or replace function horsegpt.cash_send_facts(p_transfer uuid)
returns table (status text, cents integer, from_account text, to_account text) language sql stable security definer set search_path = '' as $$
  select t.status, t.amount_cents, horsegpt.cash_account(t.from_owner_id), horsegpt.cash_account(t.to_owner_id)
    from horsegpt.cash_transfers t where t.id = p_transfer and t.accepted_at is not null;
$$;
revoke all on function horsegpt.cash_send_facts(uuid) from public, anon, authenticated;
grant execute on function horsegpt.cash_send_facts(uuid) to service_role;
