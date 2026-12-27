-- Seller payment sign-up: a seller opens Stripe's own sign-up from the app, the server saves their Stripe account once,
-- and Stripe's answers say whether they can be paid by card. Starts switched off.
-- Additive. Undo: supabase/undo/UNDO_20261226153000_horsegpt_seller_signup.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('seller_signup', false, true, 'Sellers can sign up with Stripe to be paid by card. Stays off until the attorney has answered the question about marketplace payments and Stripe Connect is on in the Stripe account.')
on conflict (key) do nothing;
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('seller_opens_per_day', '20'::jsonb, false, false, 'How many times a day one seller can open Stripe''s sign-up.', 'integer', 1, 500, null, false, 'Seller sign-up opens a day', 'Payments', 'times'),
  ('seller_recheck_seconds', '30'::jsonb, false, false, 'A seller''s status is asked for again at Stripe when they open their page and the last answer is older than this.', 'integer', 5, 86400, null, false, 'Seconds a seller''s status is kept', 'Payments', 'seconds'),
  ('seller_ask_parent_hours', '24'::jsonb, false, false, 'How long a seller under 18 waits before asking their parent again.', 'integer', 1, 720, null, false, 'Hours between asking a parent', 'Payments', 'hours'),
  ('seller_country', to_jsonb('US'::text), false, false, 'The country new seller accounts are opened in at Stripe, as two capital letters. It can''t be changed on an account later.', 'text', null, null, 2, false, 'Country of new sellers', 'Payments', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('seller_opens_per_day', 'seller_recheck_seconds', 'seller_ask_parent_hours', 'seller_country')
on conflict (key) do nothing;

alter table horsegpt.pay_accounts
  add column if not exists stripe_state text not null default 'none' check (stripe_state in ('none', 'started', 'needs', 'checking', 'ready', 'blocked')),
  add column if not exists stripe_needs text[] not null default '{}',
  add column if not exists stripe_due_at timestamptz,
  add column if not exists stripe_asked_at timestamptz,
  add column if not exists parent_asked_at timestamptz,
  add column if not exists parent_ok_by uuid,
  add column if not exists parent_ok_at timestamptz,
  add column if not exists opens_on date,
  add column if not exists opens integer not null default 0;
comment on column horsegpt.pay_accounts.stripe_state is 'What Stripe last said about this seller: ready means they can be paid by card.';
comment on column horsegpt.pay_accounts.stripe_needs is 'The names Stripe gives to what it still needs. Never the answers.';
comment on column horsegpt.pay_accounts.stripe_asked_at is 'When Stripe was asked. An older answer never replaces a newer one.';
comment on column horsegpt.pay_accounts.parent_ok_by is 'The linked parent who opened the sign-up for a seller under 18.';
create unique index if not exists pay_accounts_stripe_once on horsegpt.pay_accounts (stripe_account_id) where stripe_account_id is not null;

-- A saved Stripe account stays with its seller: it is never swapped or taken off, by anyone.
create or replace function horsegpt.guard_seller_account()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.stripe_account_id is not null and (new.stripe_account_id is distinct from old.stripe_account_id or new.owner_id <> old.owner_id) then
    raise exception 'HG_ACCOUNT_KEPT: a saved Stripe account is not changed' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger pay_accounts_kept before update on horsegpt.pay_accounts for each row execute function horsegpt.guard_seller_account();

-- The one place that says if a member can be paid by card. A seller under 18 also needs the parent who set it up to still be linked.
create or replace function horsegpt.seller_cleared(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.account_active(p_user) and exists (
    select 1 from horsegpt.pay_accounts a
     where a.owner_id = p_user and a.kind = 'seller' and a.stripe_account_id is not null and a.stripe_state = 'ready'
       and (not horsegpt.is_minor_account(p_user)
            or (a.parent_ok_by is not null and horsegpt.flag_on('market_minors') and horsegpt.is_linked_parent(a.parent_ok_by, p_user))));
$$;

-- For the basket: can this shop be paid by card right now?
create or replace function horsegpt.shop_takes_cards(p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('market_card_pay') and exists (select 1 from horsegpt.shops s where s.id = p_shop and horsegpt.seller_cleared(s.owner_id));
$$;

-- For a bill from a barn or a practice. While sign-up is switched off, bills are paid the way they always were.
create or replace function horsegpt.bill_takes_cards(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not horsegpt.flag_on('seller_signup') or exists (select 1 from horsegpt.profiles p where p.id = p_page and horsegpt.seller_cleared(p.owner_id));
$$;

-- Whose sign-up this is: the member's own, or that of a child linked to them. Anyone else is refused.
create or replace function horsegpt.seller_of(p_child uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'HG_SIGN_IN: sign in first' using errcode = '42501'; end if;
  if p_child is null or p_child = (select auth.uid()) then return (select auth.uid()); end if;
  if horsegpt.guardian_teen_link(p_child) is null then raise exception 'HG_NOT_PARENT: only a linked parent can do this' using errcode = '42501'; end if;
  return p_child;
end $$;

-- Everything the seller's page shows. Never the account's id.
create or replace function horsegpt.seller_signup_view(p_child uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_who uuid := horsegpt.seller_of(p_child); a horsegpt.pay_accounts%rowtype; v_minor boolean := horsegpt.is_minor_account(v_who);
begin
  select * into a from horsegpt.pay_accounts x where x.owner_id = v_who and x.kind = 'seller';
  return jsonb_build_object(
    'on', horsegpt.flag_on('seller_signup'), 'row', a.id, 'account', a.stripe_account_id is not null,
    'state', coalesce(a.stripe_state, 'none'), 'needs', to_jsonb(coalesce(a.stripe_needs, '{}')), 'due_at', a.stripe_due_at,
    'cleared', horsegpt.seller_cleared(v_who),
    'stale', a.stripe_account_id is not null and (a.stripe_asked_at is null or a.stripe_asked_at < clock_timestamp() - make_interval(secs => horsegpt.setting_int('seller_recheck_seconds', 30))),
    'under_18', v_minor, 'under_13', horsegpt.is_under_13_account(v_who), 'minors_on', horsegpt.flag_on('market_minors'),
    'has_parent', v_minor and horsegpt.is_linked_parent(null, v_who), 'asked_parent', a.parent_asked_at is not null,
    'parent_ok', a.parent_ok_by is not null and horsegpt.is_linked_parent(a.parent_ok_by, v_who));
end $$;

-- A seller aged 13 to 17 asks their parent, who does the sign-up. Stripe asks for a parent or guardian too.
create or replace function horsegpt.seller_signup_ask()
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := horsegpt.seller_of(null); a horsegpt.pay_accounts%rowtype; v_hours integer := horsegpt.setting_int('seller_ask_parent_hours', 24);
begin
  if not horsegpt.flag_on('seller_signup') then raise exception 'HG_OFF: seller sign-up' using errcode = '22023'; end if;
  if not horsegpt.is_minor_account(v_me) then raise exception 'HG_NO_NEED: you can do this yourself' using errcode = '22023'; end if;
  if horsegpt.is_under_13_account(v_me) or not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent sells from their own account' using errcode = '42501'; end if;
  insert into horsegpt.pay_accounts (owner_id, kind) values (v_me, 'seller') on conflict (owner_id, kind) do nothing;
  select * into a from horsegpt.pay_accounts x where x.owner_id = v_me and x.kind = 'seller' for update;
  if a.parent_asked_at > now() - make_interval(hours => v_hours) then raise exception 'HG_TOO_SOON: % hours', v_hours using errcode = '22023'; end if;
  if horsegpt.market_tell_parents(v_me, 'Your child wants to be paid by card. You set it up with Stripe', '/pay/seller?child=' || v_me, a.id) = 0 then
    raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501';
  end if;
  update horsegpt.pay_accounts set parent_asked_at = now() where id = a.id;
end $$;

-- Says yes or no to opening Stripe's sign-up, and gives back the row it is for. p_again: Stripe sent the person back for
-- a fresh link, so nothing new may be agreed to here. A parent's yes is only ever kept from the button.
create or replace function horsegpt.seller_signup_open(p_child uuid default null, p_again boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_who uuid := horsegpt.seller_of(p_child); v_me uuid := (select auth.uid()); v_minor boolean := horsegpt.is_minor_account(v_who);
  v_day date := (now() at time zone 'utc')::date; v_max integer := horsegpt.setting_int('seller_opens_per_day', 20); a horsegpt.pay_accounts%rowtype;
begin
  if not horsegpt.flag_on('seller_signup') then raise exception 'HG_OFF: seller sign-up' using errcode = '22023'; end if;
  if v_minor and (horsegpt.is_under_13_account(v_who) or not horsegpt.flag_on('market_minors')) then raise exception 'HG_ADULTS_ONLY: a parent sells from their own account' using errcode = '42501'; end if;
  if v_minor and v_who = v_me then raise exception 'HG_PARENT_DOES: a parent does this step' using errcode = '42501'; end if;
  if not v_minor and v_who <> v_me then raise exception 'HG_NOT_PARENT: they are 18 and do this themselves' using errcode = '42501'; end if;
  if not horsegpt.account_active(v_who) then raise exception 'HG_NOT_FOUND: account' using errcode = '22023'; end if;
  if not p_again then insert into horsegpt.pay_accounts (owner_id, kind) values (v_who, 'seller') on conflict (owner_id, kind) do nothing; end if;
  select * into a from horsegpt.pay_accounts x where x.owner_id = v_who and x.kind = 'seller' for update;
  if p_again and (a.stripe_account_id is null or (v_minor and a.parent_ok_by is distinct from v_me)) then raise exception 'HG_NOT_FOUND: sign-up' using errcode = '22023'; end if;
  if a.stripe_state = 'blocked' then raise exception 'HG_BLOCKED_BY_STRIPE: Stripe closed this account' using errcode = '22023'; end if;
  if a.opens_on = v_day and a.opens >= v_max then raise exception 'HG_RATE_LIMIT: % times a day', v_max using errcode = '54000'; end if;
  update horsegpt.pay_accounts x set opens_on = v_day, opens = case when x.opens_on = v_day then x.opens + 1 else 1 end,
         parent_ok_by = case when v_minor then v_me else x.parent_ok_by end,
         parent_ok_at = case when v_minor and x.parent_ok_by is distinct from v_me then now() else x.parent_ok_at end
   where x.id = a.id;
  if v_minor and a.parent_ok_by is distinct from v_me then
    perform horsegpt.audit_write('pay.seller_parent_yes', 'pay_account', a.id::text, null, jsonb_build_object('child', v_who), null);
  end if;
  return a.id;
end $$;

-- Server only from here. The account saved for a row, or nothing.
create or replace function horsegpt.svc_seller_account(p_row uuid)
returns text language sql stable security definer set search_path = '' as $$
  select a.stripe_account_id from horsegpt.pay_accounts a where a.id = p_row and a.kind = 'seller';
$$;

-- Saves a seller's Stripe account the first time and always answers with the one that is saved.
create or replace function horsegpt.svc_seller_save(p_row uuid, p_account text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_kept text; v_new boolean;
begin
  if p_account !~ '^acct_[A-Za-z0-9]{6,80}$' then raise exception 'HG_BAD_ACCOUNT: not a Stripe account' using errcode = '22023'; end if;
  update horsegpt.pay_accounts set stripe_account_id = p_account, stripe_state = 'started' where id = p_row and kind = 'seller' and stripe_account_id is null;
  v_new := found;
  select a.stripe_account_id into v_kept from horsegpt.pay_accounts a where a.id = p_row and a.kind = 'seller';
  if v_new then perform horsegpt.audit_write('pay.seller_account_saved', 'pay_account', p_row::text, null, jsonb_build_object('stripe', p_account), null); end if;
  return v_kept;
end $$;

-- Keeps what Stripe answered about an account. p_row, from the note we left on the account at Stripe, saves an account whose
-- first save was lost. An answer older than the one kept is dropped. The seller is told when it changes something for them.
create or replace function horsegpt.svc_seller_status(p_account text, p_row uuid, p_state text, p_needs text[], p_due timestamptz, p_asked timestamptz, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare a horsegpt.pay_accounts%rowtype; v_title text; v_body text;
begin
  if p_row is not null and not exists (select 1 from horsegpt.pay_accounts x where x.stripe_account_id = p_account) then perform horsegpt.svc_seller_save(p_row, p_account); end if;
  select * into a from horsegpt.pay_accounts x where x.stripe_account_id = p_account and x.kind = 'seller' for update;
  if a.id is null then return null; end if;
  if a.stripe_asked_at >= p_asked then return a.stripe_state; end if;
  update horsegpt.pay_accounts set stripe_state = p_state, stripe_due_at = p_due, stripe_asked_at = p_asked,
         stripe_needs = array(select left(n, 120) from unnest(coalesce(p_needs, '{}')) n limit 60) where id = a.id;
  if a.stripe_state <> p_state then
    perform horsegpt.audit_write('pay.seller_state', 'pay_account', a.id::text, jsonb_build_object('state', a.stripe_state), jsonb_build_object('state', p_state, 'stripe_reason', p_reason), null);
  end if;
  if a.stripe_state = p_state and not (p_state = 'ready' and p_due is not null and a.stripe_due_at is null) then return p_state; end if;
  if p_state = 'ready' and p_due is null then v_title := 'You can be paid by card now'; v_body := 'Stripe has cleared your account.';
  elsif p_state = 'ready' then v_title := 'Stripe needs something more from you'; v_body := 'You can still be paid by card. Finish it in time to keep it that way.';
  elsif p_state = 'blocked' then v_title := 'Stripe has closed your card payments'; v_body := 'Buyers can still pay you directly.';
  elsif p_state = 'needs' then v_title := 'Stripe needs something more from you'; v_body := 'You can''t be paid by card until it is done.';
  elsif a.stripe_state = 'ready' then v_title := 'Card payments are paused'; v_body := 'Stripe is checking your account.';
  else return p_state; end if;
  perform horsegpt.notify(a.owner_id, 'account', 'seller_payments', v_title, v_body, '/pay/seller', null, 'pay_account', a.id);
  if horsegpt.is_minor_account(a.owner_id) then
    perform horsegpt.market_tell_parents(a.owner_id, 'About your child''s card payments: ' || v_title, '/pay/seller?child=' || a.owner_id, a.id, v_body);
  end if;
  return p_state;
end $$;

-- A card order needs a seller Stripe has cleared. The rest of both functions is unchanged.
create or replace function horsegpt.shop_order_place(p_shop uuid, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.shops%rowtype; b record; v_id uuid; v_ship boolean := coalesce((p ->> 'ship')::boolean, false); v_max integer := horsegpt.setting_int('shop_orders_per_day', 30); v_minor boolean := horsegpt.is_minor_account(v_me); v_card boolean := coalesce((p ->> 'card')::boolean, false); v_no integer;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  if v_card and not horsegpt.flag_on('market_card_pay') then raise exception 'HG_OFF: card payments' using errcode = '22023'; end if;
  if v_minor and not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent can do this from their own account' using errcode = '42501'; end if;
  if horsegpt.shop_is_mine(p_shop) then raise exception 'HG_OWN_LISTING: this is your own shop' using errcode = '22023'; end if;
  select * into b from horsegpt.shop_basket(p_shop, p_lines, p ->> 'code', v_ship);
  select * into s from horsegpt.shops where id = p_shop for update;
  if not s.open then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if not v_ship and not s.pickup then raise exception 'HG_NO_PICKUP: this shop only ships' using errcode = '22023'; end if;
  if v_ship and char_length(btrim(coalesce(p ->> 'ship_to', ''))) < 10 then raise exception 'HG_NO_ADDRESS: write the address to send it to' using errcode = '22023'; end if;
  if horsegpt.market_num(p ->> 'seen_cents') <> b.total_cents then raise exception 'HG_PRICE_MOVED: the price changed since you opened this' using errcode = '22023'; end if;
  if btrim(coalesce(p ->> 'note', '')) <> '' and horsegpt.market_quiet_me(v_me, s.owner_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if b.total_cents < 1 then v_card := false; end if;
  if v_card and not horsegpt.seller_cleared(s.owner_id) then raise exception 'HG_NO_CARDS: this shop is not set up for cards' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.shop_orders o where o.buyer_id = v_me and o.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % orders a day', v_max using errcode = '54000'; end if;
  update horsegpt.shops set next_no = next_no + 1 where id = p_shop returning next_no - 1 into v_no;
  insert into horsegpt.shop_orders (shop_id, number, buyer_id, kind, status, pay_how, pickup, ship_to, note, items_cents, off_cents, ship_cents, total_cents, code_id)
  values (p_shop, v_no, v_me, 'online', case when v_minor then 'waiting_parent' else 'new' end, case when v_card then 'card' else 'direct' end, not v_ship, case when v_ship then left(btrim(p ->> 'ship_to'), 500) end, nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), b.items_cents, b.off_cents, b.ship_cents, b.total_cents, b.code_id) returning id into v_id;
  perform horsegpt.shop_add_lines(v_id, p_lines);
  if v_minor then
    if horsegpt.market_tell_parents(v_me, 'Your child wants to order from ' || s.name || '. Say yes or no', '/market/parent', v_id) = 0 then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
  else perform horsegpt.shop_order_start(v_id); end if;
  return v_id;
end $$;

create or replace function horsegpt.shop_order_parent(p_order uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype;
begin
  select * into o from horsegpt.shop_orders where id = p_order for update;
  if o.id is null or horsegpt.guardian_teen_link(o.buyer_id) is null then raise exception 'HG_NOT_PARENT: only a linked parent can answer this' using errcode = '42501'; end if;
  if o.status <> 'waiting_parent' then raise exception 'HG_ANSWERED: this was already answered' using errcode = '22023'; end if;
  if p_yes and not exists (select 1 from horsegpt.shops s where s.id = o.shop_id and s.open and horsegpt.flag_on('market_shops') and horsegpt.account_active(s.owner_id)
       and not exists (select 1 from horsegpt.blocks b where (b.blocker = o.buyer_id and b.blocked = s.owner_id) or (b.blocker = s.owner_id and b.blocked = o.buyer_id))) then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if p_yes and o.pay_how = 'card' and not exists (select 1 from horsegpt.shops s where s.id = o.shop_id and horsegpt.seller_cleared(s.owner_id)) then raise exception 'HG_NO_CARDS: this shop is not set up for cards' using errcode = '22023'; end if;
  if p_yes then perform horsegpt.shop_order_start(p_order); else update horsegpt.shop_orders set status = 'cancelled' where id = p_order; end if;
  perform horsegpt.audit_write('market.parent_answer', 'shop_order', p_order::text, null, jsonb_build_object('yes', p_yes), null);
  perform horsegpt.notify(o.buyer_id, 'account', 'market_parent', case when p_yes then 'Your parent said yes. Your order is in' else 'Your parent said no to your order' end, null, '/shop/orders', (select auth.uid()), 'shop_order', p_order);
end $$;

revoke all on function horsegpt.guard_seller_account(), horsegpt.seller_cleared(uuid), horsegpt.seller_of(uuid), horsegpt.shop_takes_cards(uuid), horsegpt.bill_takes_cards(uuid), horsegpt.seller_signup_view(uuid),
  horsegpt.seller_signup_ask(), horsegpt.seller_signup_open(uuid, boolean), horsegpt.svc_seller_account(uuid), horsegpt.svc_seller_save(uuid, text),
  horsegpt.svc_seller_status(text, uuid, text, text[], timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function horsegpt.shop_takes_cards(uuid), horsegpt.bill_takes_cards(uuid), horsegpt.seller_signup_view(uuid), horsegpt.seller_signup_ask(), horsegpt.seller_signup_open(uuid, boolean) to authenticated;
grant execute on function horsegpt.svc_seller_account(uuid), horsegpt.svc_seller_save(uuid, text), horsegpt.svc_seller_status(text, uuid, text, text[], timestamptz, timestamptz, text) to service_role;
