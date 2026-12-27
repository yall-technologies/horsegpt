-- Card payments go to the seller's own Stripe account. Five kinds of sale: an event ticket, a paid course or video, a creator's
-- monthly membership, a barn or vet bill, and a gift to a fundraiser. Only while seller_signup is on, and this file also keeps that
-- switch off until the owner has answered two questions and the parts listed in seller_parts_missing() are built.
-- With the switch off nothing changes. Additive. Undo: supabase/undo/UNDO_20261226154000_horsegpt_seller_charges.sql

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('seller_costs_paid_by', 'null'::jsonb, false, true, 'Who pays Stripe''s fee on a card sale, and a payment the bank takes back later. Write horsegpt or seller. Empty means not answered yet, and then seller sign-up can''t be switched on.', 'text', null, null, 10, true, 'Who pays card costs', 'Payments', null),
  ('seller_creator_wait', 'null'::jsonb, false, true, 'Do creators still wait before card money reaches their bank? Write keep (the days in Learn earnings hold) or none. Empty means not answered yet, and then seller sign-up can''t be switched on.', 'text', null, null, 10, true, 'Creators wait for their money', 'Payments', null),
  ('seller_card_fee_bps', '290'::jsonb, false, true, 'Stripe''s share of a card payment, in hundredths of a percent. Taken out of the sale only when the seller pays the card costs.', 'integer', 0, 1000, null, false, 'Stripe''s share of a card sale', 'Payments', 'bps'),
  ('seller_card_fee_cents', '30'::jsonb, false, true, 'What Stripe adds to its share on each card payment. Taken out of the sale only when the seller pays the card costs.', 'integer', 0, 500, null, false, 'Stripe''s fixed fee on a card sale', 'Payments', 'cents'),
  ('seller_checkout_minutes', '35'::jsonb, false, false, 'How long a card page for a seller''s sale stays open. Stripe allows no less than 30 minutes.', 'integer', 31, 1440, null, false, 'Minutes a seller''s card page is open', 'Payments', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('seller_costs_paid_by', 'seller_creator_wait', 'seller_card_fee_bps', 'seller_card_fee_cents', 'seller_checkout_minutes')
on conflict (key) do nothing;

-- One row for each card page opened for a seller's sale. It keeps who is paid and the rule in force then, so a later change
-- never touches an old sale. Members don't read it: they see their ticket, course, bill or gift.
create table if not exists horsegpt.seller_charges (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ticket', 'course', 'video', 'membership', 'bill', 'gift')),
  item_id uuid not null,
  sale_id uuid not null,
  buyer_id uuid references auth.users (id) on delete set null,
  seller_id uuid references auth.users (id) on delete set null,
  stripe_account text not null check (stripe_account ~ '^acct_[A-Za-z0-9]{6,80}$'),
  costs_paid_by text not null check (costs_paid_by in ('horsegpt', 'seller')),
  qty integer not null default 1 check (qty >= 1),
  amount_cents integer not null check (amount_cents > 0),
  cut_cents integer not null default 0 check (cut_cents >= 0),
  card_cost_cents integer not null default 0 check (card_cost_cents >= 0),
  currency text not null default 'usd',
  state text not null default 'open' check (state in ('open', 'paid', 'closed')),
  session_id text unique,
  payment_intent text,
  subscription_id text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  constraint seller_charges_fee_fits check (cut_cents + card_cost_cents <= amount_cents)
);
comment on table horsegpt.seller_charges is 'Card pages opened for a member''s sale, paid to that seller''s own Stripe account. item_id is what is sold, sale_id the row the payment is for.';
comment on column horsegpt.seller_charges.cut_cents is 'HorseGPT''s own share of the sale (Learn only).';
comment on column horsegpt.seller_charges.card_cost_cents is 'Taken out of the sale for Stripe''s fee when the seller pays the card costs. Worked out from settings.';
-- A repeated tap finds the page that is open already.
create unique index if not exists seller_charges_one_open on horsegpt.seller_charges (buyer_id, kind, item_id) where state = 'open';
create index if not exists seller_charges_sale on horsegpt.seller_charges (sale_id);
create index if not exists seller_charges_seller on horsegpt.seller_charges (seller_id, state);
create index if not exists seller_charges_intent on horsegpt.seller_charges (payment_intent) where payment_intent is not null;
create index if not exists seller_charges_subscription on horsegpt.seller_charges (subscription_id) where subscription_id is not null;
alter table horsegpt.seller_charges enable row level security;
alter table horsegpt.seller_charges force row level security;
create policy seller_charges_admin_select on horsegpt.seller_charges for select to authenticated using ((select horsegpt.is_admin()));
revoke all on horsegpt.seller_charges from public, anon, authenticated;
grant select on horsegpt.seller_charges to authenticated;
grant select on horsegpt.seller_charges to service_role;

alter table horsegpt.creator_earnings
  add column if not exists seller_charge_id uuid references horsegpt.seller_charges (id) on delete restrict,
  add column if not exists card_cost_cents integer not null default 0 check (card_cost_cents >= 0);
create index if not exists creator_earnings_seller_charge on horsegpt.creator_earnings (seller_charge_id) where seller_charge_id is not null;
comment on column horsegpt.creator_earnings.seller_charge_id is 'Set when the buyer''s card paid the creator''s own Stripe account, so HorseGPT owes nothing for it.';
alter table horsegpt.pay_accounts
  add column if not exists payout_wait_on text,
  add column if not exists payout_wait_days integer;
comment on column horsegpt.pay_accounts.payout_wait_on is 'The Stripe account that was told to wait payout_wait_days before paying a creator''s bank.';

create or replace function horsegpt.seller_answer(p_key text)
returns text language sql stable security definer set search_path = '' as $$
  select s.value #>> '{}' from horsegpt.system_settings s where s.key = p_key;
$$;

-- What isn't built yet. The file that builds the last of these replaces this function with an empty list. Nothing else may.
-- The timer is /api/cron/seller-pages: built, but nothing calls it until web/vercel.json lists it, every minute. It may leave
-- this list only once it has been seen running, because it alone notices a parent's link that ended.
create or replace function horsegpt.seller_parts_missing()
returns text[] language sql immutable set search_path = '' as $$
  select array['refunds', 'payments the bank takes back', 'late payments', 'stopping Learn renewals', 'the timer that closes a stopped seller''s card pages'];
$$;

-- Why seller sign-up can't be switched on, or nothing when it can. Stripe can hold money for 31 days at most.
create or replace function horsegpt.seller_switch_problem()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when horsegpt.seller_answer('seller_costs_paid_by') is null then 'first answer who pays the card costs (setting seller_costs_paid_by)'
    when horsegpt.seller_answer('seller_creator_wait') is null then 'first answer whether creators wait for their money (setting seller_creator_wait)'
    when horsegpt.seller_answer('seller_creator_wait') = 'keep' and horsegpt.setting_int('learn_earnings_hold_days', 14) > 31 then 'Stripe can hold money for 31 days at most (setting learn_earnings_hold_days)'
    when cardinality(horsegpt.seller_parts_missing()) > 0 then 'not built yet: ' || array_to_string(horsegpt.seller_parts_missing(), ', ') end;
$$;

create or replace function horsegpt.guard_seller_switch()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_why text := horsegpt.seller_switch_problem();
begin
  if v_why is not null then raise exception 'HG_NOT_READY: %', v_why using errcode = '22023'; end if;
  return new;
end $$;
create trigger feature_flags_seller_ready before insert or update on horsegpt.feature_flags
  for each row when (new.key = 'seller_signup' and new.enabled) execute function horsegpt.guard_seller_switch();

-- Only the listed answers fit, and an answer can't be taken away while sellers are being paid.
create or replace function horsegpt.guard_seller_answers()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v text := new.value #>> '{}';
begin
  if new.key = 'seller_costs_paid_by' and v not in ('horsegpt', 'seller') then raise exception 'HG_BAD_VALUE: horsegpt or seller' using errcode = '22023'; end if;
  if new.key = 'seller_creator_wait' and v not in ('keep', 'none') then raise exception 'HG_BAD_VALUE: keep or none' using errcode = '22023'; end if;
  if horsegpt.flag_on('seller_signup') and (v is null
       or (new.key = 'learn_earnings_hold_days' and v::int > 31 and horsegpt.seller_answer('seller_creator_wait') = 'keep')
       or (new.key = 'seller_creator_wait' and v = 'keep' and horsegpt.setting_int('learn_earnings_hold_days', 14) > 31)) then
    raise exception 'HG_BAD_VALUE: switch seller sign-up off first' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger system_settings_seller_answers before update on horsegpt.system_settings
  for each row when (new.key in ('seller_costs_paid_by', 'seller_creator_wait', 'learn_earnings_hold_days')) execute function horsegpt.guard_seller_answers();

-- Who is paid for a thing that is sold, right now.
create or replace function horsegpt.seller_of_sale(p_kind text, p_item uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case
    when p_kind = 'ticket' then (select e.owner_id from horsegpt.event_ticket_types t join horsegpt.events e on e.id = t.event_id where t.id = p_item)
    when p_kind in ('course', 'video') then (select p.creator_id from horsegpt.learn_prices p where p.item_kind = p_kind and p.item_id = p_item)
    when p_kind = 'membership' then p_item
    when p_kind = 'bill' then (select p.owner_id from horsegpt.client_invoices i join horsegpt.profiles p on p.id = i.barn_id where i.id = p_item)
    when p_kind = 'gift' then (select p.owner_id from horsegpt.fundraisers f join horsegpt.profiles p on p.id = f.profile_id where f.id = p_item) end;
$$;

-- May this open page still be paid? The same seller, still cleared, still with the same Stripe account.
create or replace function horsegpt.seller_charge_good(c horsegpt.seller_charges)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.seller_cleared(c.seller_id) and horsegpt.seller_of_sale(c.kind, c.item_id) = c.seller_id and exists (
    select 1 from horsegpt.pay_accounts a where a.owner_id = c.seller_id and a.kind = 'seller' and a.stripe_account_id = c.stripe_account), false);
$$;

-- What the server needs to open the card page. wait: what Stripe must be told first about paying this creator's bank, or nothing.
create or replace function horsegpt.seller_charge_view(c horsegpt.seller_charges)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'sale', c.sale_id, 'account', c.stripe_account, 'amount', c.amount_cents, 'fee', c.cut_cents + c.card_cost_cents,
    'percent', round((c.cut_cents + c.card_cost_cents) * 100.0 / c.amount_cents, 2), 'session', c.session_id, 'expires', extract(epoch from c.expires_at)::bigint,
    'wait', (select case
        when c.kind not in ('course', 'video', 'membership') then null
        when horsegpt.seller_answer('seller_creator_wait') = 'keep' and (a.payout_wait_on is distinct from c.stripe_account or a.payout_wait_days is distinct from horsegpt.setting_int('learn_earnings_hold_days', 14))
          then horsegpt.setting_int('learn_earnings_hold_days', 14)::text
        when horsegpt.seller_answer('seller_creator_wait') = 'none' and a.payout_wait_on = c.stripe_account and a.payout_wait_days is not null then 'minimum' end
      from horsegpt.pay_accounts a where a.owner_id = c.seller_id and a.kind = 'seller'));
$$;

-- Server only from here. Opens the one card page for this buyer and this thing, or answers with the one that is open. The seller,
-- the amount and the fee are read here, never taken from the caller. Nothing while seller sign-up is off: the sale is paid as always.
-- 'close' names an open page that no longer fits (the price, the seller or the number of tickets changed): close it at Stripe, then ask again.
create or replace function horsegpt.svc_seller_charge_open(p_kind text, p_sale uuid, p_buyer uuid, p_qty integer default 1)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_item uuid; v_amount integer; v_cut integer := 0; v_cost integer := 0; v_seller uuid; v_account text; v_by text := horsegpt.seller_answer('seller_costs_paid_by');
  o horsegpt.seller_charges%rowtype; c horsegpt.seller_charges%rowtype;
begin
  if not horsegpt.flag_on('seller_signup') then return null; end if;
  if v_by is null or horsegpt.seller_answer('seller_creator_wait') is null then raise exception 'HG_NO_CARDS: not set up yet' using errcode = '22023'; end if;
  if p_buyer is null or p_qty is null or p_qty not between 1 and 10 or (p_kind <> 'ticket' and p_qty <> 1) then raise exception 'HG_BAD_VALUE: sale' using errcode = '22023'; end if;
  if p_kind = 'ticket' then
    select t.id, t.price_cents * p_qty into v_item, v_amount from horsegpt.event_ticket_types t where t.id = p_sale and t.sale = 'stripe';
  elsif p_kind in ('course', 'video') then
    -- 'canceled' as well: a second tap at the same moment cancels the first one's row, and either may get here first.
    select b.item_id, b.amount_cents into v_item, v_amount from horsegpt.learn_purchases b where b.id = p_sale and b.buyer_id = p_buyer and b.item_kind = p_kind and b.status in ('pending', 'canceled');
  elsif p_kind = 'membership' then
    select m.creator_id, m.monthly_cents into v_item, v_amount from horsegpt.learn_memberships m where m.id = p_sale and m.member_id = p_buyer and m.status in ('pending', 'canceled') and m.started_at is null;
  elsif p_kind = 'bill' then
    select i.id, (select sum(l.amount_cents) from horsegpt.invoice_lines l where l.invoice_id = i.id)::integer into v_item, v_amount from horsegpt.client_invoices i where i.id = p_sale and i.client_user_id = p_buyer and i.status in ('sent', 'overdue');
  elsif p_kind = 'gift' then
    select d.fundraiser_id, d.amount_cents into v_item, v_amount from horsegpt.fundraiser_donations d where d.id = p_sale and d.donor_id = p_buyer and d.status = 'pending';
  end if;
  if v_item is null or coalesce(v_amount, 0) < 1 then raise exception 'HG_NOT_FOUND: nothing to pay' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('seller_charge:' || p_buyer || p_kind || v_item, 0));
  v_seller := horsegpt.seller_of_sale(p_kind, v_item);
  select a.stripe_account_id into v_account from horsegpt.pay_accounts a where a.owner_id = v_seller and a.kind = 'seller' for share;
  if v_seller is null or v_account is null or not horsegpt.seller_cleared(v_seller) then raise exception 'HG_NO_CARDS: this seller can''t be paid by card' using errcode = '22023'; end if;
  if p_kind in ('course', 'video', 'membership') then v_cut := round(v_amount::numeric * horsegpt.learn_fee_bps() / 10000)::int; end if;
  if v_by = 'seller' then
    v_cost := least(ceil(v_amount::numeric * horsegpt.setting_int('seller_card_fee_bps', 290) / 10000)::int + horsegpt.setting_int('seller_card_fee_cents', 30), v_amount - v_cut);
  end if;
  select * into o from horsegpt.seller_charges x where x.buyer_id = p_buyer and x.kind = p_kind and x.item_id = v_item and x.state = 'open' for update;
  if o.id is not null then
    if o.seller_id = v_seller and o.stripe_account = v_account and o.costs_paid_by = v_by and o.qty = p_qty and o.amount_cents = v_amount and o.cut_cents = v_cut and o.card_cost_cents = v_cost
       and (p_kind <> 'gift' or exists (select 1 from horsegpt.fundraiser_donations was, horsegpt.fundraiser_donations now_
             where was.id = o.sale_id and now_.id = p_sale and was.show_name = now_.show_name and was.message is not distinct from now_.message))
       and (o.session_id is not null or o.expires_at > now() + interval '30 minutes 30 seconds') then
      return horsegpt.seller_charge_view(o);
    end if;
    if o.session_id is not null then return jsonb_build_object('close', o.id, 'session', o.session_id); end if;
    -- No page was ever saved for it, so no buyer was sent to one.
    update horsegpt.seller_charges set state = 'closed' where id = o.id;
  end if;
  insert into horsegpt.seller_charges (kind, item_id, sale_id, buyer_id, seller_id, stripe_account, costs_paid_by, qty, amount_cents, cut_cents, card_cost_cents, expires_at)
  values (p_kind, v_item, p_sale, p_buyer, v_seller, v_account, v_by, p_qty, v_amount, v_cut, v_cost, now() + make_interval(mins => horsegpt.setting_int('seller_checkout_minutes', 35)))
  returning * into c;
  return horsegpt.seller_charge_view(c);
end $$;

-- Keeps the page Stripe opened, on the sale's own row too. False: the buyer may not be sent to it (the seller stopped being
-- cleared meanwhile, or the page was replaced), so close it at Stripe.
create or replace function horsegpt.svc_seller_charge_saved(p_charge uuid, p_session text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare c horsegpt.seller_charges%rowtype;
begin
  select * into c from horsegpt.seller_charges x where x.id = p_charge for update;
  if c.id is null or c.state <> 'open' or coalesce(p_session, '') !~ '^[A-Za-z0-9_]{6,200}$' or c.session_id <> p_session then return false; end if;
  update horsegpt.seller_charges set session_id = p_session where id = c.id;
  if c.kind in ('course', 'video') then update horsegpt.learn_purchases set stripe_session_id = p_session where id = c.sale_id and status in ('pending', 'canceled') and stripe_session_id is null;
  elsif c.kind = 'membership' then update horsegpt.learn_memberships set stripe_session_id = p_session where id = c.sale_id and started_at is null and stripe_session_id is null;
  elsif c.kind = 'gift' then update horsegpt.fundraiser_donations set stripe_session = p_session where id = c.sale_id and status = 'pending' and stripe_session is null; end if;
  return horsegpt.seller_charge_good(c);
end $$;

create or replace function horsegpt.svc_seller_charge_closed(p_charge uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.seller_charges set state = 'closed' where id = p_charge and state = 'open';
$$;

-- Open pages that may not be paid any more. The server closes them at Stripe, and asks again without the ones it has tried
-- (p_skip) until none are left.
create or replace function horsegpt.svc_seller_charges_to_close(p_most integer default 50, p_skip uuid[] default '{}')
returns table (id uuid, session_id text) language sql stable security definer set search_path = '' as $$
  select c.id, c.session_id from horsegpt.seller_charges c
   where c.state = 'open' and c.session_id is not null and c.expires_at > now() and c.id <> all (coalesce(p_skip, '{}')) and not horsegpt.seller_charge_good(c)
   order by c.created_at, c.id limit p_most;
$$;

-- Stripe says a page was paid. Counted once, however often Stripe says it. Staff are told when the page, the amount or the seller
-- isn't what was kept; a payment that got through as the seller stopped being cleared is kept as paid, because it was.
create or replace function horsegpt.svc_seller_charge_paid(p_charge uuid, p_session text, p_amount integer, p_currency text, p_payment_intent text, p_subscription text)
returns text language plpgsql security definer set search_path = '' as $$
declare c horsegpt.seller_charges%rowtype; v_why text;
begin
  select * into c from horsegpt.seller_charges x where x.id = p_charge for update;
  if c.id is null then return 'refused_unknown'; end if;
  if c.session_id is distinct from p_session then v_why := 'refused_session';
  elsif p_amount is distinct from c.amount_cents or lower(coalesce(p_currency, '')) <> c.currency then v_why := 'refused_amount'; end if;
  if v_why is not null then
    perform horsegpt.tell_staff('other', 'seller-charge-' || c.id, 'A card payment to a seller doesn''t match', 'Payment page ' || coalesce(p_session, 'unknown') || ' isn''t what was opened for this sale. Look at it in Stripe.', '/admin/dlq');
    return v_why;
  end if;
  if c.state = 'paid' then return 'duplicate'; end if;
  update horsegpt.seller_charges set state = 'paid', paid_at = now(), payment_intent = p_payment_intent, subscription_id = p_subscription where id = c.id;
  if not horsegpt.seller_charge_good(c) then
    perform horsegpt.tell_staff('other', 'seller-charge-' || c.id, 'A seller was paid by card as they stopped being cleared', 'Payment page ' || c.session_id || ' was paid just as this changed. Look at it in Stripe.', '/admin/dlq');
  end if;
  return 'paid';
end $$;

-- Stripe was told how long to wait before it pays this creator's bank (nothing: as short as Stripe allows).
create or replace function horsegpt.svc_seller_wait_set(p_account text, p_days integer)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.pay_accounts set payout_wait_on = p_account, payout_wait_days = p_days where stripe_account_id = p_account and kind = 'seller';
$$;

-- A sale whose card page paid the creator's own Stripe account is kept as paid out from the start, so nobody pays it a second
-- time. HorseGPT's share, and so the commissions, are the ones kept with the page. The rest is unchanged.
create or replace function horsegpt.learn_add_earning(p_creator uuid, p_entry text, p_source text, p_purchase uuid, p_membership uuid, p_buyer uuid, p_title text, p_gross integer, p_ref text, p_test boolean, p_fee_bps integer default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_bps int := coalesce(p_fee_bps, horsegpt.learn_fee_bps()); v_fee int; v_age text; v_hold int; v_n int; c horsegpt.seller_charges%rowtype;
begin
  v_fee := round(p_gross::numeric * v_bps / 10000)::int;
  v_age := horsegpt.learn_age_group(p_creator);
  v_hold := coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_earnings_hold_days'), 14);
  if p_entry = 'sale' then
    select * into c from horsegpt.seller_charges x where x.sale_id = coalesce(p_purchase, p_membership) and x.kind in ('course', 'video', 'membership') and x.session_id is not null order by x.created_at desc limit 1;
    if c.id is not null then
      v_fee := round(p_gross::numeric * c.cut_cents / c.amount_cents)::int;
      v_bps := round(c.cut_cents::numeric * 10000 / c.amount_cents)::int;
    end if;
  end if;
  insert into horsegpt.creator_earnings (creator_id, entry_kind, source_kind, purchase_id, membership_id, buyer_id, item_title,
    gross_cents, platform_fee_bps, platform_fee_cents, net_cents, creator_age_group, payout_route, available_on, test_mode, stripe_ref,
    seller_charge_id, card_cost_cents, payout_id, paid_out_at)
  values (p_creator, p_entry, p_source, p_purchase, p_membership, p_buyer, p_title, p_gross, v_bps, v_fee, p_gross - v_fee,
    v_age, case when v_age = 'under_13' then 'parent' else 'member' end,
    case when p_entry = 'sale' then current_date + v_hold else current_date end, coalesce(p_test, true), p_ref,
    c.id, coalesce(c.card_cost_cents, 0), 'card:' || c.id, case when c.id is not null then now() end)
  on conflict (stripe_ref) do nothing;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

-- What a creator sees: card costs they paid are part of what was taken off. The rest of these three is unchanged.
create or replace function horsegpt.learn_my_earnings(p_limit integer default 100)
returns table (id uuid, entry_kind text, source_kind text, item_title text, gross_cents integer, platform_fee_cents integer, net_cents integer, available_on date, status text, test_mode boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, e.entry_kind, e.source_kind, e.item_title, e.gross_cents, e.platform_fee_cents + e.card_cost_cents, e.net_cents - e.card_cost_cents, e.available_on,
         case when e.payout_id is not null then 'paid_out' when e.available_on <= current_date then 'available' else 'pending' end,
         e.test_mode, e.created_at
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member()
  order by e.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;
create or replace function horsegpt.learn_my_earnings_summary()
returns table (sales integer, gross_cents bigint, fee_cents bigint, net_cents bigint, pending_cents bigint, available_cents bigint, paid_out_cents bigint, members integer, fee_bps integer, hold_days integer, payout_route text, test_only boolean)
language sql stable security definer set search_path = '' as $$
  select count(*) filter (where e.entry_kind = 'sale')::int,
         coalesce(sum(e.gross_cents), 0), coalesce(sum(e.platform_fee_cents + e.card_cost_cents), 0), coalesce(sum(e.net_cents - e.card_cost_cents), 0),
         coalesce(sum(e.net_cents - e.card_cost_cents) filter (where e.payout_id is null and e.available_on > current_date), 0),
         coalesce(sum(e.net_cents - e.card_cost_cents) filter (where e.payout_id is null and e.available_on <= current_date), 0),
         coalesce(sum(e.net_cents - e.card_cost_cents) filter (where e.payout_id is not null), 0),
         (select count(*)::int from horsegpt.learn_memberships m where m.creator_id = (select auth.uid()) and m.status in ('active', 'past_due')),
         horsegpt.learn_fee_bps(),
         coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_earnings_hold_days'), 14),
         case when horsegpt.parent_paid((select auth.uid())) then 'parent' else 'member' end,
         coalesce(bool_and(e.test_mode), true)
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member();
$$;
create or replace function horsegpt.cash_earnings(p_user uuid)
returns table (id uuid, cents integer, what text, state text, at timestamptz, ready_on date)
language sql stable security definer set search_path = '' as $$
  select a.id, a.amount_cents, 'Someone you invited paid for something',
         case when a.status = 'paid' then 'paid' when a.status = 'payable' or a.hold_until <= now() then 'ready' else 'waiting' end, a.created_at, a.hold_until::date
    from horsegpt.affiliate_ledger a where a.payee_id = p_user and a.status in ('held', 'payable', 'paid')
  union all
  select e.id, e.net_cents - e.card_cost_cents, e.item_title,
         case when e.paid_out_at is not null then 'paid' when e.available_on <= current_date then 'ready' else 'waiting' end, e.created_at, e.available_on
    from horsegpt.creator_earnings e where e.payee_id = p_user and not e.test_mode
  union all
  select l.id, l.amount_cents, 'Someone you invited paid for something',
         case when l.paid_out_at is not null then 'paid' when l.available_on <= current_date then 'ready' else 'waiting' end, l.created_at, l.available_on
    from horsegpt.learn_affiliate_earnings l where l.payee_id = p_user and not l.test_mode;
$$;

revoke all on function horsegpt.seller_answer(text), horsegpt.seller_parts_missing(), horsegpt.seller_switch_problem(), horsegpt.guard_seller_switch(), horsegpt.guard_seller_answers(), horsegpt.seller_of_sale(text, uuid),
  horsegpt.seller_charge_good(horsegpt.seller_charges), horsegpt.seller_charge_view(horsegpt.seller_charges), horsegpt.svc_seller_charge_open(text, uuid, uuid, integer), horsegpt.svc_seller_charge_saved(uuid, text),
  horsegpt.svc_seller_charge_closed(uuid), horsegpt.svc_seller_charges_to_close(integer, uuid[]), horsegpt.svc_seller_charge_paid(uuid, text, integer, text, text, text), horsegpt.svc_seller_wait_set(text, integer) from public, anon, authenticated;
grant execute on function horsegpt.svc_seller_charge_open(text, uuid, uuid, integer), horsegpt.svc_seller_charge_saved(uuid, text), horsegpt.svc_seller_charge_closed(uuid),
  horsegpt.svc_seller_charges_to_close(integer, uuid[]), horsegpt.svc_seller_charge_paid(uuid, text, integer, text, text, text), horsegpt.svc_seller_wait_set(text, integer) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('seller_charges', 'id', '{id}', 'financial_ledger_entry', 'seller_charge', null, null, 'buyer_id', 'belongs_to', true, true, 'Card pages paid to a seller, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger seller_charges_node after delete on horsegpt.seller_charges for each row execute function core.sync_node_trigger();
