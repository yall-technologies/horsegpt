-- From an offer to a finished deal: offers and counters, special prices for people who saved an ad, visits and trials, the steps of a deal, problems, refunds, papers both sides sign, and reviews after a real deal.
-- Additive. Undo: supabase/undo/UNDO_20261226210200_horsegpt_market_deals.sql

alter table horsegpt.tradingpost_orders
  add column if not exists kind text not null default 'ad' check (kind in ('ad', 'auction', 'shop')),
  add column if not exists offer_id uuid,
  add column if not exists lot_id uuid,
  add column if not exists deposit_cents integer check (deposit_cents > 0),
  add column if not exists terms text check (char_length(terms) <= 1000),
  add column if not exists deposit_at timestamptz,
  add column if not exists sent_money_at timestamptz,
  add column if not exists got_money_at timestamptz,
  add column if not exists handed_at timestamptz,
  add column if not exists got_item_at timestamptz,
  add column if not exists done_at timestamptz,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid,
  add column if not exists cancel_asked_at timestamptz,
  add column if not exists cancel_asked_by uuid,
  add column if not exists cancel_reason text check (char_length(cancel_reason) <= 500),
  add column if not exists staff_asked_at timestamptz,
  add column if not exists refund_due_at timestamptz,
  add column if not exists refund_reason text check (char_length(refund_reason) <= 1000);
create index if not exists tradingpost_orders_listing_idx on horsegpt.tradingpost_orders (listing_uuid) where listing_uuid is not null;
create index if not exists tradingpost_orders_buyer_idx on horsegpt.tradingpost_orders (buyer_id, created_at desc);
create index if not exists tradingpost_orders_seller_idx on horsegpt.tradingpost_orders (seller_id, created_at desc);
create index if not exists tradingpost_orders_wait_idx on horsegpt.tradingpost_orders (got_item_at) where status = 'paid' and released_at is null;

create table if not exists horsegpt.market_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  seller_id uuid not null references auth.users (id) on delete cascade,
  from_buyer boolean not null default true,
  amount_cents integer not null check (amount_cents between 1 and 2000000000),
  deposit_cents integer check (deposit_cents > 0),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('waiting_parent', 'open', 'waiting_seller_parent', 'countered', 'accepted', 'declined', 'taken_back', 'expired')),
  answers uuid references horsegpt.market_offers (id) on delete set null,
  too_low boolean not null default false,
  seller_parent text check (seller_parent in ('yes', 'no')),
  sent_at timestamptz,
  expires_at timestamptz not null,
  answered_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create unique index if not exists market_offers_one_idx on horsegpt.market_offers (listing_id, buyer_id) where status in ('open', 'waiting_parent', 'waiting_seller_parent');
create index if not exists market_offers_buyer_idx on horsegpt.market_offers (buyer_id, created_at desc);
create index if not exists market_offers_seller_idx on horsegpt.market_offers (seller_id, created_at desc);
create index if not exists market_offers_due_idx on horsegpt.market_offers (expires_at) where status in ('open', 'waiting_parent', 'waiting_seller_parent');
create index if not exists market_offers_answers_idx on horsegpt.market_offers (answers) where answers is not null;
comment on table horsegpt.market_offers is 'Offers and counter offers on an ad, one open at a time for each buyer.';

create table if not exists horsegpt.market_saver_prices (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  amount_cents integer not null check (amount_cents between 1 and 2000000000),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists market_saver_prices_idx on horsegpt.market_saver_prices (listing_id, created_at desc);
comment on table horsegpt.market_saver_prices is 'A lower price a seller offers only to members who saved the ad.';

create table if not exists horsegpt.market_visits (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references horsegpt.listings (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  seller_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('visit', 'trial', 'vet_check')),
  starts_at timestamptz not null,
  ends_at timestamptz,
  who text check (char_length(who) <= 160),
  note text check (char_length(note) <= 1000),
  status text not null default 'asked' check (status in ('asked', 'yes', 'no', 'called_off')),
  answer text check (char_length(answer) <= 1000),
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists market_visits_buyer_idx on horsegpt.market_visits (buyer_id, starts_at desc);
create index if not exists market_visits_seller_idx on horsegpt.market_visits (seller_id, starts_at desc);
create index if not exists market_visits_listing_idx on horsegpt.market_visits (listing_id);
comment on table horsegpt.market_visits is 'Visits, trials and vet checks a buyer asked for, and the seller''s answer.';

create table if not exists horsegpt.market_case_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references horsegpt.tradingpost_orders (id) on delete cascade,
  by_user uuid references auth.users (id) on delete set null,
  staff boolean not null default false,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists market_case_notes_idx on horsegpt.market_case_notes (order_id, created_at);
create index if not exists market_case_notes_by_idx on horsegpt.market_case_notes (by_user) where by_user is not null;
comment on table horsegpt.market_case_notes is 'What buyer, seller and staff wrote about a problem with a deal.';

create table if not exists horsegpt.market_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references horsegpt.tradingpost_orders (id) on delete cascade,
  payer_id uuid references auth.users (id) on delete set null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  stripe_session_id text not null unique check (stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$'),
  payment_intent text,
  status text not null default 'paid' check (status in ('paid', 'extra', 'refunded')),
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists market_payments_order_idx on horsegpt.market_payments (order_id);
create index if not exists market_payments_payer_idx on horsegpt.market_payments (payer_id) where payer_id is not null;
create index if not exists market_payments_intent_idx on horsegpt.market_payments (payment_intent) where payment_intent is not null;
comment on table horsegpt.market_payments is 'Card payments for deals and shop orders. The table refuses anything but a test card.';

alter table horsegpt.dealpapers
  add column if not exists title text check (char_length(title) <= 160),
  add column if not exists body text check (char_length(body) <= 12000),
  add column if not exists terms text check (char_length(terms) <= 2000),
  add column if not exists liens text check (char_length(liens) <= 500),
  add column if not exists visit_id uuid references horsegpt.market_visits (id) on delete set null,
  add column if not exists owner_signed text check (char_length(owner_signed) <= 120),
  add column if not exists owner_signed_at timestamptz,
  add column if not exists other_signed text check (char_length(other_signed) <= 120),
  add column if not exists other_signed_at timestamptz;
create unique index if not exists dealpapers_visit_uidx on horsegpt.dealpapers (visit_id) where visit_id is not null;
create index if not exists dealpapers_other_idx on horsegpt.dealpapers (counterparty_id) where counterparty_id is not null;

alter table horsegpt.market_offers enable row level security;
alter table horsegpt.market_offers force row level security;
alter table horsegpt.market_saver_prices enable row level security;
alter table horsegpt.market_saver_prices force row level security;
alter table horsegpt.market_visits enable row level security;
alter table horsegpt.market_visits force row level security;
alter table horsegpt.market_case_notes enable row level security;
alter table horsegpt.market_case_notes force row level security;
alter table horsegpt.market_payments enable row level security;
alter table horsegpt.market_payments force row level security;

-- True for the buyer, the seller, a linked parent of either, and staff.
create or replace function horsegpt.in_market_deal(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.tradingpost_orders o where o.id = p_order and horsegpt.market_acts_for(o.buyer_id, o.seller_id) is not null) or horsegpt.is_admin();
$$;
-- True when this note was written by the adult on the other side of a deal and the reader is under 18: their parent reads it.
create or replace function horsegpt.case_note_quiet(p_order uuid, p_by uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.tradingpost_orders o where o.id = p_order and p_by in (o.buyer_id, o.seller_id) and p_by <> (select auth.uid()) and horsegpt.market_quiet_me(o.buyer_id, o.seller_id));
$$;
-- sent_at is when an offer reached the seller. One a parent has not said yes to, or under the seller's own lowest price, is not shown to the seller.
create policy market_offers_read on horsegpt.market_offers for select to authenticated
  using (buyer_id = (select auth.uid()) or (sent_at is not null and horsegpt.listing_is_mine(listing_id)) or horsegpt.is_my_child(buyer_id) or (sent_at is not null and horsegpt.is_my_child(seller_id)));
create policy market_offers_quiet on horsegpt.market_offers as restrictive for select to authenticated using (note is null or not horsegpt.market_quiet_me(buyer_id, seller_id));
create policy market_saver_prices_read on horsegpt.market_saver_prices for select to authenticated
  using (horsegpt.listing_is_mine(listing_id) or (horsegpt.can_view_listing(listing_id) and exists (select 1 from horsegpt.listing_saves s where s.listing_id = market_saver_prices.listing_id and s.user_id = (select auth.uid()) and s.created_at < market_saver_prices.created_at)));
create policy market_visits_read on horsegpt.market_visits for select to authenticated using (buyer_id = (select auth.uid()) or horsegpt.listing_is_mine(listing_id) or horsegpt.is_my_child(buyer_id) or horsegpt.is_my_child(seller_id));
create policy market_visits_quiet on horsegpt.market_visits as restrictive for select to authenticated using (coalesce(who, note, answer) is null or not horsegpt.market_quiet_me(buyer_id, seller_id));
create policy market_case_notes_read on horsegpt.market_case_notes for select to authenticated using (horsegpt.in_market_deal(order_id) and (staff or not horsegpt.case_note_quiet(order_id, by_user)));
create policy market_payments_read on horsegpt.market_payments for select to authenticated using (horsegpt.in_market_deal(order_id));

revoke all on horsegpt.market_offers, horsegpt.market_saver_prices, horsegpt.market_visits, horsegpt.market_case_notes, horsegpt.market_payments from public, anon, authenticated;
grant select on horsegpt.market_offers, horsegpt.market_saver_prices, horsegpt.market_visits to authenticated;
-- The two sides don't see which staff member wrote, or the card company's own numbers.
grant select (id, order_id, staff, body, created_at) on horsegpt.market_case_notes to authenticated;
grant select (id, order_id, amount_cents, currency, status, refunded_at, created_at) on horsegpt.market_payments to authenticated;
-- A linked parent reads the papers they are asked to sign.
create policy dealpapers_parent on horsegpt.dealpapers for select to authenticated using (horsegpt.is_my_child(owner_id) or horsegpt.is_my_child(counterparty_id));
-- Terms can be changed until both sides sign, so a child reads a paper with an adult once it is signed.
create policy dealpapers_quiet on horsegpt.dealpapers as restrictive for select to authenticated using (body is null or status = 'signed' or not horsegpt.market_quiet_me(owner_id, counterparty_id));
grant select, insert, update, delete on horsegpt.market_offers, horsegpt.market_saver_prices, horsegpt.market_visits, horsegpt.market_case_notes, horsegpt.market_payments to service_role;

-- ---------- Papers ----------
create or replace function horsegpt.market_paper_words(p_key text, p jsonb)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text := horsegpt.setting(p_key) #>> '{}'; r record; v_say text;
begin
  for r in select key, value from jsonb_each_text(p) loop
    v_say := coalesce(nullif(r.value, ''), 'none');
    -- "Pat P." or "Pickup by June 1." at the end of a sentence keeps one full stop, not two.
    v := replace(replace(v, '{' || r.key || '}.', regexp_replace(v_say, '[.[:space:]]+$', '') || '.'), '{' || r.key || '}', v_say);
  end loop;
  return left(v, 12000);
end $$;

-- The name on a paper is the same for both sides and for the minute job, which has nobody signed in: an online sale that
-- ends by itself still names its buyer and seller. A rider under 18 is initials only.
create or replace function horsegpt.market_paper_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when a.adult_on > current_date then 'Young rider ' || horsegpt.initials(a.first_name, a.last_name)
              when a.name_display = 'full' then a.first_name || ' ' || a.last_name
              when a.name_display = 'first_only' then a.first_name
              else a.first_name || ' ' || left(a.last_name, 1) || '.' end
  from horsegpt.accounts a where a.user_id = p_user;
$$;

-- Writes the paper of a deal again from its facts. Not once anybody has signed: changing the terms clears the names first.
create or replace function horsegpt.market_paper_fill(p_paper uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.dealpapers%rowtype; o horsegpt.tradingpost_orders%rowtype; v horsegpt.market_visits%rowtype; l horsegpt.listings%rowtype;
  -- The day written on a paper is HorseGPT's own business day, so an evening sale isn't dated tomorrow.
  v_tz text := coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'UTC');
begin
  select * into d from horsegpt.dealpapers where id = p_paper;
  if d.visit_id is not null then
    select * into v from horsegpt.market_visits where id = d.visit_id;
    select * into l from horsegpt.listings where id = v.listing_id;
    update horsegpt.dealpapers set title = 'Trial agreement: ' || l.title, body = horsegpt.market_paper_words('market_trial_words', jsonb_build_object('seller', horsegpt.market_paper_name(d.owner_id), 'buyer', horsegpt.market_paper_name(d.counterparty_id), 'item', l.title,
      'price', coalesce('$' || to_char(l.price_cents / 100.0, 'FM999,999,999,990.00'), 'a price both agree on'), 'start', to_char(v.starts_at at time zone v_tz, 'FMMonth FMDD, YYYY'), 'end', to_char(coalesce(v.ends_at, v.starts_at) at time zone v_tz, 'FMMonth FMDD, YYYY'), 'terms', d.terms)) where id = p_paper;
  elsif d.order_id is not null then
    select * into o from horsegpt.tradingpost_orders where id = d.order_id;
    select * into l from horsegpt.listings where id = o.listing_uuid;
    update horsegpt.dealpapers set title = 'Bill of sale: ' || coalesce(l.title, 'Marketplace sale'), body = horsegpt.market_paper_words('market_bill_words', jsonb_build_object('seller', horsegpt.market_paper_name(d.owner_id), 'buyer', horsegpt.market_paper_name(d.counterparty_id),
      'item', coalesce(l.title, 'the item') || coalesce(' (' || nullif(concat_ws(', ', l.foal_year::text, l.color, l.breed, l.sex, l.registry_horse_id), '') || ')', ''),
      'price', '$' || to_char(o.amount_cents / 100.0, 'FM999,999,999,990.00'), 'date', to_char(o.created_at at time zone v_tz, 'FMMonth FMDD, YYYY'), 'liens', d.liens, 'terms', coalesce(d.terms, o.terms))) where id = p_paper;
  end if;
end $$;

create or replace function horsegpt.deal_paper_terms(p_paper uuid, p_terms text, p_liens text)
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.dealpapers%rowtype; v_me uuid := (select auth.uid()); v_side uuid; v_other uuid;
begin
  select * into d from horsegpt.dealpapers where id = p_paper for update;
  v_side := horsegpt.market_acts_for(d.owner_id, d.counterparty_id);
  if d.id is null or v_side is null then raise exception 'HG_NOT_FOUND: paper' using errcode = '22023'; end if;
  if horsegpt.market_quiet_me(d.owner_id, d.counterparty_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if d.status = 'signed' or d.body is null then raise exception 'HG_SIGNED: this paper is finished' using errcode = '22023'; end if;
  update horsegpt.dealpapers set terms = nullif(left(btrim(coalesce(p_terms, '')), 2000), ''), liens = nullif(left(btrim(coalesce(p_liens, '')), 500), ''), owner_signed = null, owner_signed_at = null, other_signed = null, other_signed_at = null where id = p_paper;
  perform horsegpt.market_paper_fill(p_paper);
  v_other := case when v_side = d.owner_id then d.counterparty_id else d.owner_id end;
  if horsegpt.market_quiet(d.owner_id, d.counterparty_id) and horsegpt.is_minor_account(v_other) then perform horsegpt.market_tell_parents(v_other, 'The terms of your child''s paper changed. Read them', '/deal-papers/' || p_paper, p_paper); end if;
  if d.owner_signed is not null or d.other_signed is not null then
    perform horsegpt.notify(v_other, 'messages', 'paper_changed', 'The terms changed. Read them and sign again', d.title, '/deal-papers/' || p_paper, v_me, 'dealpaper', p_paper);
  end if;
end $$;

-- Each side types their name. A linked parent signs for a child; a child under 18 can't sign.
create or replace function horsegpt.deal_paper_sign(p_paper uuid, p_name text, p_words text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare d horsegpt.dealpapers%rowtype; v_me uuid := (select auth.uid()); v_name text := btrim(coalesce(p_name, '')); v_owner boolean; v_done boolean;
begin
  select * into d from horsegpt.dealpapers where id = p_paper for update;
  -- your own side first; then, for a parent who deals with their own child, the child's side
  v_owner := case when v_me = d.owner_id then d.owner_signed is null or not horsegpt.is_my_child(d.counterparty_id)
                  when v_me = d.counterparty_id then d.other_signed is not null and horsegpt.is_my_child(d.owner_id)
                  else horsegpt.is_my_child(d.owner_id) end;
  if d.id is null or not horsegpt.is_member() or not (v_owner or v_me = d.counterparty_id or horsegpt.guardian_teen_link(d.counterparty_id) is not null) then raise exception 'HG_NOT_FOUND: paper' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_NEEDS_PARENT: a linked parent signs this' using errcode = '42501'; end if;
  if d.status = 'signed' or d.body is null then raise exception 'HG_SIGNED: this paper is finished' using errcode = '22023'; end if;
  -- the words that were read are the words that get signed
  if p_words is distinct from md5(d.body) and p_words is not null then raise exception 'HG_CHANGED: the paper changed since you opened it' using errcode = '22023'; end if;
  if char_length(v_name) not between 3 and 120 or v_name !~ ' ' then raise exception 'HG_BAD_NAME: type your first and last name' using errcode = '22023'; end if;
  if v_owner then update horsegpt.dealpapers set owner_signed = v_name, owner_signed_at = now() where id = p_paper returning other_signed is not null into v_done;
  else update horsegpt.dealpapers set other_signed = v_name, other_signed_at = now() where id = p_paper returning owner_signed is not null into v_done; end if;
  if v_done then update horsegpt.dealpapers set status = 'signed', signed_at = now() where id = p_paper; end if;
  perform horsegpt.audit_write('market.paper_sign', 'dealpaper', p_paper::text, null, jsonb_build_object('side', case when v_owner then 'seller' else 'buyer' end, 'words', md5(d.body)), null);
  perform horsegpt.notify(case when v_owner then d.counterparty_id else d.owner_id end, 'messages', 'paper_signed', case when v_done then 'Both sides signed' else 'The other side signed. It is your turn' end, d.title, '/deal-papers/' || p_paper, v_me, 'dealpaper', p_paper);
  return case when v_done then 'signed' else 'waiting' end;
end $$;

-- ---------- Private words between an adult and a member under 18 ----------
-- The row of a deal is read by both sides, so an adult's own words don't stay on it: a fixed line does, and the words go to the notes, where the parent reads them.
create or replace function horsegpt.guard_quiet_words()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_minor uuid; v_words text; v_problem boolean := new.problem_reason is not null and new.problem_reason is distinct from old.problem_reason; v_off boolean := new.cancel_reason is not null and new.cancel_reason is distinct from old.cancel_reason;
begin
  if v_me is null or v_me not in (new.buyer_id, new.seller_id) or not horsegpt.market_quiet(new.buyer_id, new.seller_id) then return new; end if;
  if not (v_problem or v_off) then return new; end if;
  v_words := concat_ws(chr(10), case when v_problem then new.problem_reason end, case when v_off then new.cancel_reason end);
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  v_minor := case when v_me = new.buyer_id then new.seller_id else new.buyer_id end;
  insert into horsegpt.market_case_notes (order_id, by_user, body) values (new.id, v_me, v_words);
  if v_problem then new.problem_reason := horsegpt.market_quiet_line(); end if;
  if v_off then new.cancel_reason := horsegpt.market_quiet_line(); end if;
  perform horsegpt.market_tell_parents(v_minor, 'There is a message about your child''s deal', '/market/deals/' || new.id, new.id, left(v_words, 200));
  return new;
end $$;
create trigger tradingpost_quiet_words before update on horsegpt.tradingpost_orders for each row when (new.problem_reason is distinct from old.problem_reason or new.cancel_reason is distinct from old.cancel_reason) execute function horsegpt.guard_quiet_words();

-- ---------- Opening a deal ----------
create or replace function horsegpt.market_deal_open(p_listing uuid, p_buyer uuid, p_cents bigint, p_kind text, p_offer uuid, p_lot uuid, p_deposit integer, p_terms text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare l horsegpt.listings%rowtype; v_id uuid := gen_random_uuid(); v_paper uuid; v_many boolean; v_quiet boolean; v_terms text := nullif(left(btrim(coalesce(p_terms, '')), 1000), '');
begin
  select * into l from horsegpt.listings where id = p_listing for update;
  v_quiet := horsegpt.market_quiet(p_buyer, l.seller_id);
  v_many := horsegpt.listing_section(l.kind, l.details) in ('feed', 'stallion_service');
  if p_cents is null or p_cents not between 1 and 2000000000 then raise exception 'HG_BAD_OFFER: price' using errcode = '22023'; end if;
  if not v_many and exists (select 1 from horsegpt.tradingpost_orders o where o.listing_uuid = p_listing and o.cancelled_at is null and o.done_at is null and o.status not in ('refunded', 'settled')) then raise exception 'HG_TAKEN: somebody else has a deal on this ad' using errcode = '22023'; end if;
  -- The last lock, whatever called this: a price on an ad by somebody under 18 has a linked parent's yes, on the offer or on the ad at that very price.
  if p_kind = 'ad' and horsegpt.is_minor_account(l.seller_id) and not horsegpt.is_linked_parent(p_buyer, l.seller_id)
     and not exists (select 1 from horsegpt.market_offers f where f.id = p_offer and f.listing_id = p_listing and f.buyer_id = p_buyer and f.amount_cents = p_cents and f.seller_parent = 'yes')
     and (p_offer is not null or l.parent_ok is distinct from 'yes' or l.price_cents is distinct from p_cents) then
    raise exception 'HG_SELLER_PARENT: a linked parent has not said yes to this price' using errcode = '42501';
  end if;
  if p_kind = 'ad' and (select auth.uid()) <> l.seller_id and horsegpt.is_minor_account((select auth.uid())) then
    raise exception 'HG_ADULT_ANSWERS: an adult on this page answers with a price' using errcode = '42501';
  end if;
  insert into horsegpt.tradingpost_orders (id, listing_uuid, horse_uuid, seller_id, buyer_id, amount_cents, status, idempotency_key, kind, offer_id, lot_id, deposit_cents, terms)
  values (v_id, p_listing, l.animal_id, l.seller_id, p_buyer, p_cents, 'open', 'deal-' || v_id, p_kind, p_offer, p_lot, p_deposit, case when not v_quiet then v_terms end);
  if not v_many then
    perform set_config('horsegpt.allow_listing_system', 'on', true);
    update horsegpt.listings set status = 'pending' where id = p_listing and status in ('active', 'expired');
    perform set_config('horsegpt.allow_listing_system', 'off', true);
  end if;
  insert into horsegpt.dealpapers (owner_id, counterparty_id, horse_uuid, kind, status, order_id, terms) values (l.seller_id, p_buyer, l.animal_id, 'bill_of_sale', 'draft', v_id, case when v_quiet then v_terms end) returning id into v_paper;
  perform horsegpt.market_paper_fill(v_paper);
  perform horsegpt.notify(l.seller_id, 'messages', 'deal_open', 'You have a deal', l.title, '/market/deals/' || v_id, p_buyer, 'tradingpost_order', v_id);
  perform horsegpt.notify(p_buyer, 'messages', 'deal_open', 'You have a deal', l.title, '/market/deals/' || v_id, l.seller_id, 'tradingpost_order', v_id);
  if horsegpt.is_minor_account(p_buyer) then perform horsegpt.market_tell_parents(p_buyer, 'Your child has a deal on the Marketplace', '/market/deals/' || v_id, v_id); end if;
  if horsegpt.is_minor_account(l.seller_id) then perform horsegpt.market_tell_parents(l.seller_id, 'Your child has a deal on the Marketplace', '/market/deals/' || v_id, v_id); end if;
  return v_id;
end $$;

-- The checks every buyer passes before an offer or a purchase.
create or replace function horsegpt.market_may_buy(p_listing uuid)
returns horsegpt.listings language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l horsegpt.listings%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into l from horsegpt.listings where id = p_listing;
  if l.id is null or l.status <> 'active' or not horsegpt.listing_open_to(p_listing, v_me) then raise exception 'HG_NOT_FOUND: ad' using errcode = '22023'; end if;
  if horsegpt.listing_is_mine(p_listing) or l.seller_id = v_me then raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) and not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent can do this from their own account' using errcode = '42501'; end if;
  return l;
end $$;

create or replace function horsegpt.market_offer_make(p_listing uuid, p_cents bigint, p_note text, p_deposit bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l horsegpt.listings%rowtype; v_id uuid; v_max integer := horsegpt.setting_int('offers_per_day', 20); v_hours integer := horsegpt.setting_int('offer_hours', 48); v_low bigint; v_minor boolean := horsegpt.is_minor_account(v_me);
begin
  if not horsegpt.flag_on('market_offers') then raise exception 'HG_OFF: offers' using errcode = '22023'; end if;
  l := horsegpt.market_may_buy(p_listing);
  if l.price_mode in ('auction', 'free') then raise exception 'HG_NO_OFFERS: this ad takes no offers' using errcode = '22023'; end if;
  if btrim(coalesce(p_note, '')) <> '' and horsegpt.market_quiet_me(v_me, l.seller_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if p_cents is null or p_cents not between 1 and 2000000000 or p_deposit >= p_cents then raise exception 'HG_BAD_OFFER: enter your offer' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.market_offers o where o.buyer_id = v_me and o.from_buyer and o.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % offers a day', v_max using errcode = '54000'; end if;
  update horsegpt.market_offers set status = 'expired' where listing_id = p_listing and buyer_id = v_me and status in ('open', 'waiting_parent', 'waiting_seller_parent') and expires_at <= now();
  if exists (select 1 from horsegpt.market_offers o where o.listing_id = p_listing and o.buyer_id = v_me and o.status in ('open', 'waiting_parent', 'waiting_seller_parent')) then raise exception 'HG_OPEN_OFFER: you already have an offer on this ad' using errcode = '22023'; end if;
  select p.min_offer_cents into v_low from horsegpt.listing_private p where p.listing_id = p_listing;
  if v_minor and horsegpt.market_tell_parents(v_me, 'Your child wants to make an offer. Say yes or no', '/market/parent', p_listing) = 0 then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
  insert into horsegpt.market_offers (listing_id, buyer_id, seller_id, amount_cents, deposit_cents, note, status, too_low, expires_at, answered_at, sent_at)
  values (p_listing, v_me, l.seller_id, p_cents, nullif(p_deposit, 0), nullif(left(btrim(coalesce(p_note, '')), 1000), ''), case when p_cents < v_low then 'declined' when v_minor then 'waiting_parent' else 'open' end, coalesce(p_cents < v_low, false), now() + make_interval(hours => v_hours), case when p_cents < v_low then now() end, case when p_cents < v_low or v_minor then null else now() end) returning id into v_id;
  if p_cents < v_low then return v_id; end if;
  if not v_minor then perform horsegpt.market_offer_tell(v_id); end if;
  return v_id;
end $$;

-- Tells the seller about an offer and puts the buyer in their leads.
create or replace function horsegpt.market_offer_tell(p_offer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.market_offers%rowtype; l horsegpt.listings%rowtype;
begin
  select * into o from horsegpt.market_offers where id = p_offer;
  select * into l from horsegpt.listings where id = o.listing_id;
  insert into horsegpt.sales_leads (created_by, barn_id, animal_id, buyer_name, buyer_user_id, source, status, listing_ref, notes)
  values (l.seller_id, null, l.animal_id, left(horsegpt.member_label(o.buyer_id, null), 120), o.buyer_id, 'HorseGPT market', 'offer', l.id, 'Offered $' || to_char(o.amount_cents / 100.0, 'FM999,999,999,990.00'));
  perform horsegpt.notify(l.seller_id, 'messages', 'offer_new', 'You have an offer: $' || to_char(o.amount_cents / 100.0, 'FM999,999,999,990'), l.title, '/market/offers', o.buyer_id, 'market_offer', o.id);
  if horsegpt.market_quiet(o.buyer_id, l.seller_id) then perform horsegpt.market_tell_parents(l.seller_id, 'An offer on your child''s ad: $' || to_char(o.amount_cents / 100.0, 'FM999,999,999,990'), '/market/parent', o.id, left(o.note, 200)); end if;
end $$;

-- True when an agreed price on this seller's ad waits for a linked parent: the seller is under 18, and neither the buyer nor the person answering is that parent.
create or replace function horsegpt.market_parent_first(p_seller uuid, p_buyer uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_minor_account(p_seller) and not exists (select 1 from unnest(array[p_buyer, (select auth.uid())]) w(who) where w.who is not null and horsegpt.is_linked_parent(w.who, p_seller));
$$;

-- Both sides agreed on a price and the seller is under 18: their parent is asked, and both sides are told who it waits for.
create or replace function horsegpt.market_ask_parent(p_offer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.market_offers%rowtype; v_title text;
begin
  update horsegpt.market_offers set status = 'waiting_seller_parent', answered_at = null, expires_at = now() + make_interval(hours => horsegpt.setting_int('offer_hours', 48)) where id = p_offer returning * into o;
  select l.title into v_title from horsegpt.listings l where l.id = o.listing_id;
  if horsegpt.market_tell_parents(o.seller_id, 'Your child wants to accept an offer. Say yes or no', '/market/parent', p_offer, v_title) = 0 then raise exception 'HG_SELLER_PARENT: the seller has no linked parent' using errcode = '22023'; end if;
  if o.buyer_id is distinct from v_me then perform horsegpt.notify(o.buyer_id, 'messages', 'offer_parent', 'The seller''s parent or guardian has to say yes to this offer', v_title, '/market/offers', v_me, 'market_offer', p_offer); end if;
  if o.seller_id is distinct from v_me then perform horsegpt.notify(o.seller_id, 'messages', 'offer_parent', 'Your parent or guardian has to say yes to this offer', v_title, '/market/offers', v_me, 'market_offer', p_offer); end if;
end $$;

create or replace function horsegpt.market_offer_answer(p_offer uuid, p_answer text, p_cents bigint, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.market_offers%rowtype; l horsegpt.listings%rowtype; v_seller boolean; v_ask boolean; v_id uuid; v_other uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from horsegpt.market_offers where id = p_offer for update;
  v_seller := horsegpt.listing_is_mine(o.listing_id);
  if o.id is null or o.too_low or not (v_seller or o.buyer_id = v_me) or (v_seller and o.sent_at is null) then raise exception 'HG_NOT_FOUND: offer' using errcode = '22023'; end if;
  if p_answer = 'take_back' then
    -- once both sides agreed and the seller's parent is asked, either side can still step back
    if o.status <> 'waiting_seller_parent' and ((o.from_buyer and o.buyer_id <> v_me) or (not o.from_buyer and not v_seller)) then raise exception 'HG_NOT_YOURS: offer' using errcode = '42501'; end if;
    update horsegpt.market_offers set status = 'taken_back', answered_at = now() where id = p_offer and status in ('open', 'waiting_parent', 'waiting_seller_parent');
    if not found then raise exception 'HG_ANSWERED: this offer was already answered' using errcode = '22023'; end if;
    if o.status = 'waiting_seller_parent' then
      perform horsegpt.notify(case when o.buyer_id = v_me then o.seller_id else o.buyer_id end, 'messages', 'offer_no', 'The other side took the offer back', (select x.title from horsegpt.listings x where x.id = o.listing_id), '/market/offers', v_me, 'market_offer', p_offer);
    end if;
    return p_offer;
  end if;
  if o.status <> 'open' then raise exception 'HG_ANSWERED: this offer was already answered' using errcode = '22023'; end if;
  if o.expires_at <= now() then raise exception 'HG_EXPIRED: this offer ran out' using errcode = '22023'; end if;
  if (o.from_buyer and not v_seller) or (not o.from_buyer and o.buyer_id <> v_me) then raise exception 'HG_THEIR_TURN: the other side answers this one' using errcode = '42501'; end if;
  v_other := case when o.from_buyer then o.buyer_id else o.seller_id end;
  select * into l from horsegpt.listings where id = o.listing_id;
  if p_answer = 'decline' then
    update horsegpt.market_offers set status = 'declined', answered_at = now() where id = p_offer;
    perform horsegpt.notify(v_other, 'messages', 'offer_no', case when o.from_buyer then 'The seller said no to your offer' else 'The buyer said no to your price' end, l.title, '/market/offers', v_me, 'market_offer', p_offer);
    return p_offer;
  end if;
  if l.status <> 'active' then raise exception 'HG_TAKEN: the ad has another deal or is down' using errcode = '22023'; end if;
  -- somebody under 18 who helps run a page can say no for it, but an adult on the page agrees to a price or sends one
  if v_seller and v_me <> l.seller_id and horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULT_ANSWERS: an adult on this page answers with a price' using errcode = '42501'; end if;
  v_ask := p_answer = 'accept' and horsegpt.market_parent_first(l.seller_id, o.buyer_id);
  if v_ask and not horsegpt.is_linked_parent(null, l.seller_id) then
    if l.seller_id = v_me then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
    raise exception 'HG_SELLER_PARENT: the seller has no linked parent' using errcode = '22023';
  end if;
  -- hidden by reports, run out, or one side blocked the other since
  if not horsegpt.listing_open_to(o.listing_id, o.buyer_id) then raise exception 'HG_AD_DOWN: the ad is not open to both of you' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) and v_me = o.buyer_id and p_answer = 'counter' then raise exception 'HG_COUNTER_MINOR: take this back and send a new offer for a parent to see' using errcode = '42501'; end if;
  if p_answer = 'counter' then
    if btrim(coalesce(p_note, '')) <> '' and horsegpt.market_quiet_me(o.buyer_id, o.seller_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
    if p_cents is null or p_cents not between 1 and 2000000000 or p_cents = o.amount_cents then raise exception 'HG_BAD_OFFER: enter a different price' using errcode = '22023'; end if;
    update horsegpt.market_offers set status = 'countered', answered_at = now() where id = p_offer;
    insert into horsegpt.market_offers (listing_id, buyer_id, seller_id, from_buyer, amount_cents, deposit_cents, note, answers, expires_at, sent_at)
    values (o.listing_id, o.buyer_id, o.seller_id, not o.from_buyer, p_cents, case when o.deposit_cents < p_cents then o.deposit_cents end, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), p_offer, now() + make_interval(hours => horsegpt.setting_int('offer_hours', 48)), now()) returning id into v_id;
    perform horsegpt.notify(v_other, 'messages', 'offer_counter', 'A new price: $' || to_char(p_cents / 100.0, 'FM999,999,999,990'), l.title, '/market/offers', v_me, 'market_offer', v_id);
    if horsegpt.market_quiet(o.buyer_id, o.seller_id) and horsegpt.is_minor_account(v_other) then perform horsegpt.market_tell_parents(v_other, 'A new price for your child: $' || to_char(p_cents / 100.0, 'FM999,999,999,990'), '/market/parent', v_id, left(p_note, 200)); end if;
    return v_id;
  end if;
  if p_answer <> 'accept' then raise exception 'HG_BAD_KIND: answer' using errcode = '22023'; end if;
  if o.buyer_id = v_me then
    perform horsegpt.market_may_buy(o.listing_id);
    if horsegpt.is_minor_account(v_me) then raise exception 'HG_COUNTER_MINOR: take this back and send a new offer for a parent to see' using errcode = '42501'; end if;
  end if;
  -- a seller under 18: no deal yet. Nothing comes back, and the offer waits for their parent.
  if v_ask then perform horsegpt.market_ask_parent(p_offer); return null; end if;
  update horsegpt.market_offers set status = 'accepted', answered_at = now(), seller_parent = case when horsegpt.is_minor_account(l.seller_id) then 'yes' end where id = p_offer;
  return horsegpt.market_deal_open(o.listing_id, o.buyer_id, o.amount_cents, 'ad', p_offer, null, o.deposit_cents, o.note);
end $$;

-- The buyer's parent says yes before an offer goes out. The seller's parent says yes before an agreed price becomes a deal.
create or replace function horsegpt.market_offer_parent(p_offer uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.market_offers%rowtype; l horsegpt.listings%rowtype; v_buyers boolean; v_sellers boolean; v_deal uuid;
begin
  select * into o from horsegpt.market_offers where id = p_offer for update;
  v_buyers := o.id is not null and horsegpt.is_my_child(o.buyer_id);
  v_sellers := o.sent_at is not null and horsegpt.is_my_child(o.seller_id) and horsegpt.is_minor_account(o.seller_id);
  if v_buyers is not true and v_sellers is not true then raise exception 'HG_NOT_PARENT: only a linked parent can answer this' using errcode = '42501'; end if;
  if p_yes is null then raise exception 'HG_BAD_KIND: answer' using errcode = '22023'; end if;
  if v_sellers and o.status = 'waiting_seller_parent' then
    select * into l from horsegpt.listings where id = o.listing_id;
    if p_yes then
      if o.expires_at <= now() then raise exception 'HG_ANSWERED: this offer ran out' using errcode = '22023'; end if;
      if l.status <> 'active' then raise exception 'HG_TAKEN: the ad has another deal or is down' using errcode = '22023'; end if;
      if not horsegpt.listing_open_to(o.listing_id, o.buyer_id) then raise exception 'HG_AD_DOWN: the ad is not open to both of you' using errcode = '22023'; end if;
    end if;
    update horsegpt.market_offers set status = case when p_yes then 'accepted' else 'declined' end, seller_parent = case when p_yes then 'yes' else 'no' end, answered_at = now() where id = p_offer;
    if p_yes then v_deal := horsegpt.market_deal_open(o.listing_id, o.buyer_id, o.amount_cents, 'ad', p_offer, null, o.deposit_cents, o.note);
    else perform horsegpt.notify(o.buyer_id, 'messages', 'offer_no', 'The seller''s parent or guardian said no to this offer', l.title, '/market/offers', null, 'market_offer', p_offer); end if;
    perform horsegpt.audit_write('market.parent_answer', 'market_offer', p_offer::text, null, jsonb_build_object('yes', p_yes, 'side', 'seller'), null);
    perform horsegpt.notify(o.seller_id, 'account', 'market_parent', case when p_yes then 'Your parent said yes. Your deal is open' else 'Your parent said no to this offer' end, l.title, coalesce('/market/deals/' || v_deal, '/market/offers'), (select auth.uid()), 'market_offer', p_offer);
    return;
  end if;
  if o.status <> 'waiting_parent' then raise exception 'HG_ANSWERED: this was already answered' using errcode = '22023'; end if;
  if p_yes and o.expires_at <= now() then raise exception 'HG_ANSWERED: this offer ran out' using errcode = '22023'; end if;
  if p_yes and not exists (select 1 from horsegpt.listings x where x.id = o.listing_id and x.status = 'active' and horsegpt.listing_open_to(x.id, o.buyer_id)) then raise exception 'HG_AD_DOWN: the ad is down' using errcode = '22023'; end if;
  update horsegpt.market_offers set status = case when p_yes then 'open' else 'taken_back' end, sent_at = case when p_yes then now() end, expires_at = now() + make_interval(hours => horsegpt.setting_int('offer_hours', 48)) where id = p_offer;
  if p_yes then perform horsegpt.market_offer_tell(p_offer); end if;
  perform horsegpt.audit_write('market.parent_answer', 'market_offer', p_offer::text, null, jsonb_build_object('yes', p_yes), null);
  perform horsegpt.notify(o.buyer_id, 'account', 'market_parent', case when p_yes then 'Your parent said yes. Your offer is with the seller' else 'Your parent said no to your offer' end, null, '/market/offers', (select auth.uid()), 'market_offer', p_offer);
end $$;

-- Offers sent the older way, as a message about an ad, follow the same rule: no price is agreed there by somebody under 18.
create or replace function horsegpt.guard_listing_inquiry()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not horsegpt.listing_is_mine(old.listing_id)
     and new.status is distinct from old.status and new.status <> 'closed' then
    raise exception 'HG_INQUIRY_LOCKED: only the seller can answer, accept or decline' using errcode = '42501';
  end if;
  if new.kind = 'offer' and new.status = 'accepted' and old.status is distinct from 'accepted' and horsegpt.is_minor_account((select auth.uid())) then
    raise exception 'HG_ADULT_ANSWERS: an adult answers this one' using errcode = '42501';
  end if;
  return new;
end $$;

-- Buying at the asking price, or at the special price sent to people who saved the ad.
create or replace function horsegpt.market_buy(p_listing uuid, p_special uuid, p_seen bigint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l horsegpt.listings%rowtype; v_cents bigint; v_offer uuid;
begin
  l := horsegpt.market_may_buy(p_listing);
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_COUNTER_MINOR: send an offer at this price, so a parent can say yes' using errcode = '42501'; end if;
  if p_special is not null then
    select s.amount_cents into v_cents from horsegpt.market_saver_prices s join horsegpt.listing_saves v on v.listing_id = s.listing_id and v.user_id = v_me and v.created_at < s.created_at where s.id = p_special and s.listing_id = p_listing and s.expires_at > now();
    if v_cents is null then raise exception 'HG_EXPIRED: this price ran out' using errcode = '22023'; end if;
  else
    if l.price_mode not in ('fixed', 'obo', 'adoption_fee') or l.price_cents is null then raise exception 'HG_NO_PRICE: ask the seller for the price' using errcode = '22023'; end if;
    v_cents := l.price_cents;
  end if;
  if p_seen <> v_cents then raise exception 'HG_PRICE_MOVED: the price changed since you opened this' using errcode = '22023'; end if;
  update horsegpt.market_offers set status = 'taken_back', answered_at = now() where listing_id = p_listing and buyer_id = v_me and status in ('open', 'waiting_parent', 'waiting_seller_parent');
  -- A special price is the seller's own word. On an ad by somebody under 18 it waits for their parent like any other offer.
  if v_cents is distinct from l.price_cents and horsegpt.market_parent_first(l.seller_id, v_me) then
    insert into horsegpt.market_offers (listing_id, buyer_id, seller_id, amount_cents, status, expires_at, sent_at) values (p_listing, v_me, l.seller_id, v_cents, 'waiting_seller_parent', now(), now()) returning id into v_offer;
    perform horsegpt.market_ask_parent(v_offer);
    return null;
  end if;
  return horsegpt.market_deal_open(p_listing, v_me, v_cents, 'ad', null, null, null, null);
end $$;

create or replace function horsegpt.market_special_send(p_listing uuid, p_cents bigint)
returns integer language plpgsql security definer set search_path = '' as $$
declare l horsegpt.listings%rowtype; v_gap integer := horsegpt.setting_int('saver_offer_gap_days', 7); v_id uuid; v_n integer := 0; r record;
begin
  if not horsegpt.is_member() or not horsegpt.listing_is_mine(p_listing) then raise exception 'HG_NOT_YOURS: ad' using errcode = '42501'; end if;
  select * into l from horsegpt.listings where id = p_listing for update;
  if l.status <> 'active' then raise exception 'HG_NOT_LIVE: the ad is not up' using errcode = '22023'; end if;
  if l.seller_id <> (select auth.uid()) and horsegpt.is_minor_account((select auth.uid())) then raise exception 'HG_ADULT_ANSWERS: an adult on this page answers with a price' using errcode = '42501'; end if;
  if p_cents is null or p_cents < 1 or l.price_cents is null or p_cents >= l.price_cents then raise exception 'HG_BAD_OFFER: the special price has to be lower than the price on the ad' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.market_saver_prices s where s.listing_id = p_listing and s.created_at > now() - make_interval(days => v_gap)) then raise exception 'HG_TOO_SOON: % days between special prices', v_gap using errcode = '22023'; end if;
  insert into horsegpt.market_saver_prices (listing_id, amount_cents, expires_at) values (p_listing, p_cents, now() + make_interval(days => horsegpt.setting_int('saver_offer_days', 3))) returning id into v_id;
  for r in select s.user_id from horsegpt.listing_saves s where s.listing_id = p_listing and horsegpt.listing_open_to(p_listing, s.user_id) loop
    perform horsegpt.notify(r.user_id, 'messages', 'ad_special', 'A special price for you: $' || to_char(p_cents / 100.0, 'FM999,999,999,990'), l.title, '/market/' || p_listing, null, 'listing', p_listing);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function horsegpt.market_offers_list(p_listing uuid)
returns table (id uuid, listing_id uuid, title text, photo_path text, asking_cents bigint, amount_cents integer, deposit_cents integer, note text, status text, mine boolean, from_buyer boolean, my_turn boolean, other_label text, expires_at timestamptz, created_at timestamptz, order_id uuid, seller_parent text) language sql stable security definer set search_path = '' as $$
  select o.id, l.id, l.title, l.photos -> 0 ->> 'path', l.price_cents, o.amount_cents, o.deposit_cents, case when o.note is not null and horsegpt.market_quiet_me(o.buyer_id, o.seller_id) then horsegpt.market_quiet_line() else o.note end, case when o.status in ('open', 'waiting_seller_parent') and o.expires_at <= now() then 'expired' else o.status end, o.buyer_id = (select auth.uid()), o.from_buyer,
         o.status = 'open' and o.expires_at > now() and l.status = 'active' and (o.from_buyer <> (o.buyer_id = (select auth.uid()))),
         case when o.buyer_id = (select auth.uid()) then horsegpt.member_label(l.seller_id, l.profile_id) else horsegpt.member_label(o.buyer_id, null) end, o.expires_at, o.created_at,
         (select t.id from horsegpt.tradingpost_orders t where t.offer_id = o.id limit 1), o.seller_parent
    from horsegpt.market_offers o join horsegpt.listings l on l.id = o.listing_id
   where horsegpt.is_member() and (p_listing is null or l.id = p_listing) and o.status <> 'countered'
     and (o.buyer_id = (select auth.uid()) or (o.sent_at is not null and horsegpt.listing_is_mine(l.id) and not horsegpt.blocked_by_me(o.buyer_id)))
   order by o.status in ('open', 'waiting_seller_parent') and o.expires_at > now() desc, o.created_at desc limit 200;
$$;

-- ---------- Steps of a deal ----------
create or replace function horsegpt.market_deal_step(p_order uuid, p_step text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.tradingpost_orders%rowtype; v_buyer boolean; v_words text; v_title text; v_done boolean := false;
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null or v_me is null or v_me not in (o.buyer_id, o.seller_id) then raise exception 'HG_NOT_FOUND: deal' using errcode = '22023'; end if;
  if o.cancelled_at is not null or o.status in ('refunded', 'settled') or o.done_at is not null or o.refund_due_at is not null then raise exception 'HG_FINISHED: this deal is over' using errcode = '22023'; end if;
  if o.problem_at is not null and (select r.problem_freezes from horsegpt.sale_rules() r) then raise exception 'HG_FROZEN: a problem is open on this deal' using errcode = '22023'; end if;
  v_buyer := v_me = o.buyer_id;
  -- the deal goes on, so an open ask to call it off is dropped
  if o.cancel_asked_at is not null then update horsegpt.tradingpost_orders set cancel_asked_at = null, cancel_asked_by = null, cancel_reason = null where id = p_order; end if;
  if p_step = 'sent_money' and v_buyer and o.status = 'open' then
    update horsegpt.tradingpost_orders set sent_money_at = coalesce(sent_money_at, now()) where id = p_order; v_words := 'The buyer says they paid you. Tell us when you have it';
  elsif p_step = 'got_deposit' and not v_buyer and o.status = 'open' and o.deposit_cents is not null then
    update horsegpt.tradingpost_orders set deposit_at = coalesce(deposit_at, now()) where id = p_order; v_words := 'The seller has your deposit';
  elsif p_step = 'got_money' and not v_buyer and o.status = 'open' then
    update horsegpt.tradingpost_orders set got_money_at = coalesce(got_money_at, now()) where id = p_order; v_words := 'The seller has your payment';
  elsif p_step = 'handed' and not v_buyer then
    update horsegpt.tradingpost_orders set handed_at = coalesce(handed_at, now()) where id = p_order; v_words := 'The seller says you have it now. Tell us when you do';
  elsif p_step = 'got_item' and v_buyer then
    update horsegpt.tradingpost_orders set got_item_at = coalesce(got_item_at, now()) where id = p_order; v_words := 'The buyer has it';
  else raise exception 'HG_BAD_STEP: that step is not yours or not open yet' using errcode = '22023'; end if;
  select l.title into v_title from horsegpt.listings l where l.id = o.listing_uuid;
  -- Paid outside HorseGPT: finished once the seller has the money and the buyer has the item. No fee and no commission.
  update horsegpt.tradingpost_orders set done_at = now() where id = p_order and status = 'open' and got_money_at is not null and got_item_at is not null returning true into v_done;
  if v_done then
    perform horsegpt.market_deal_sold(p_order);
    v_words := 'The deal is done';
    perform horsegpt.notify(o.buyer_id, 'messages', 'deal_review', 'How did it go? Review the seller', v_title, '/market/deals/' || p_order, null, 'tradingpost_order', p_order);
  end if;
  perform horsegpt.notify(case when v_buyer then o.seller_id else o.buyer_id end, 'messages', 'deal_step', v_words, v_title, '/market/deals/' || p_order, v_me, 'tradingpost_order', p_order);
  return case when v_done then 'done' else 'ok' end;
end $$;

-- The ad becomes sold, and the offers still open on it are closed with a word to each buyer.
create or replace function horsegpt.market_deal_sold(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype; r record; v_title text;
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order;
  if o.listing_uuid is null then return; end if;
  perform set_config('horsegpt.allow_listing_system', 'on', true);
  update horsegpt.listings l set status = 'sold', sold_cents = o.amount_cents where l.id = o.listing_uuid and l.status in ('active', 'pending', 'expired') and horsegpt.listing_section(l.kind, l.details) not in ('feed', 'stallion_service') returning l.title into v_title;
  perform set_config('horsegpt.allow_listing_system', 'off', true);
  if v_title is null then return; end if;
  for r in update horsegpt.market_offers f set status = 'declined', answered_at = now() where f.listing_id = o.listing_uuid and f.status in ('open', 'waiting_parent', 'waiting_seller_parent') returning f.buyer_id loop
    perform horsegpt.notify(r.buyer_id, 'messages', 'offer_no', 'It sold to somebody else', v_title, '/market/offers', null, 'listing', o.listing_uuid);
  end loop;
end $$;

-- Before anything has moved either side can call it off. Once money, a deposit or the item moved, or a problem is open, one side asks and the other agrees, or staff decide.
create or replace function horsegpt.market_deal_cancel(p_order uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.tradingpost_orders%rowtype; v_reason text := btrim(coalesce(p_reason, '')); v_title text; v_side uuid; v_agree boolean; v_moved boolean; v_quiet boolean; v_minor uuid;
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  v_side := horsegpt.market_acts_for(o.buyer_id, o.seller_id);
  if o.id is null or v_me is null or (v_side is null and not horsegpt.is_admin()) then raise exception 'HG_NOT_FOUND: deal' using errcode = '22023'; end if;
  if o.cancelled_at is not null or o.done_at is not null or o.status <> 'open' then raise exception 'HG_FINISHED: this deal is over' using errcode = '22023'; end if;
  v_quiet := horsegpt.market_quiet(o.buyer_id, o.seller_id);
  v_minor := case when v_quiet then case when horsegpt.is_minor_account(o.buyer_id) then o.buyer_id else o.seller_id end end;
  v_agree := v_side is not null and o.cancel_asked_by <> v_side;
  if v_me = v_minor then
    if v_reason <> '' then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  elsif char_length(v_reason) > 500 or (v_reason = '' and v_agree is not true) then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  v_moved := coalesce(o.sent_money_at, o.deposit_at, o.got_money_at, o.handed_at, o.got_item_at, o.problem_at) is not null;
  select l.title into v_title from horsegpt.listings l where l.id = o.listing_uuid;
  if v_moved and v_side is not null and v_agree is not true then
    if o.cancel_asked_by = v_side then raise exception 'HG_ASKED: you already asked the other side' using errcode = '22023'; end if;
    update horsegpt.tradingpost_orders set cancel_asked_at = now(), cancel_asked_by = v_side, cancel_reason = nullif(v_reason, '') where id = p_order;
    perform horsegpt.audit_write('market.deal_cancel_ask', 'tradingpost_order', p_order::text, null, null, nullif(v_reason, ''));
    perform horsegpt.notify(case when v_side = o.buyer_id then o.seller_id else o.buyer_id end, 'messages', 'deal_off_ask', 'The other side asks to call off the deal', v_title, '/market/deals/' || p_order, v_me, 'tradingpost_order', p_order);
    if v_minor <> v_side then perform horsegpt.market_tell_parents(v_minor, 'The other side asks to call off your child''s deal', '/market/deals/' || p_order, p_order); end if;
    return 'asked';
  end if;
  update horsegpt.tradingpost_orders set cancelled_at = now(), cancelled_by = v_me, cancel_reason = coalesce(nullif(v_reason, ''), o.cancel_reason), problem_at = null, problem_by = null, problem_reason = null, staff_asked_at = null where id = p_order;
  delete from horsegpt.dealpapers d where d.order_id = p_order and d.status = 'draft';
  -- an item that already left waits with the seller instead of going straight back up for sale
  perform horsegpt.market_deal_reopen(o.listing_uuid, case when coalesce(o.handed_at, o.got_item_at) is null then 'active' else 'withdrawn' end);
  perform horsegpt.audit_write('market.deal_cancel', 'tradingpost_order', p_order::text, case when o.problem_at is not null then jsonb_build_object('problem', o.problem_reason) end, null, nullif(v_reason, ''));
  perform horsegpt.notify(w.who, 'messages', 'deal_off', 'The deal was called off', concat_ws(': ', v_title, case when w.who <> v_minor or v_minor is null or v_side is null then nullif(v_reason, '') end), '/market/deals/' || p_order, v_me, 'tradingpost_order', p_order) from unnest(array[o.buyer_id, o.seller_id]) w(who) where w.who <> v_me;
  if v_minor is not null then perform horsegpt.market_tell_parents(v_minor, 'Your child''s deal was called off', '/market/deals/' || p_order, p_order); end if;
  return 'off';
end $$;

-- Puts an ad back up after a deal falls through. When a rule for live ads refuses it, it waits with the seller instead.
create or replace function horsegpt.market_deal_reopen(p_listing uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('horsegpt.allow_listing_system', 'on', true);
  begin
    update horsegpt.listings set status = p_status where id = p_listing and status in ('pending', 'sold');
  exception when others then
    update horsegpt.listings set status = 'withdrawn' where id = p_listing and status in ('pending', 'sold');
  end;
  perform set_config('horsegpt.allow_listing_system', 'off', true);
end $$;

-- ---------- Problems: talk first, then staff ----------
create or replace function horsegpt.market_case_say(p_order uuid, p_body text, p_open boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.tradingpost_orders%rowtype; v_body text := btrim(coalesce(p_body, '')); v_side uuid; v_staff boolean; v_quiet boolean; v_minor uuid; v_moved boolean;
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null or v_me is null or not horsegpt.in_market_deal(p_order) then raise exception 'HG_NOT_FOUND: deal' using errcode = '22023'; end if;
  v_side := horsegpt.market_acts_for(o.buyer_id, o.seller_id);
  v_staff := v_side is null;
  v_quiet := horsegpt.market_quiet(o.buyer_id, o.seller_id);
  v_minor := case when v_quiet then case when horsegpt.is_minor_account(o.buyer_id) then o.buyer_id else o.seller_id end end;
  if v_me = v_minor then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if v_body = '' or char_length(v_body) > (case when p_open then 1000 else 2000 end) then raise exception 'HG_REASON: write what happened' using errcode = '22023'; end if;
  if p_open then
    if v_staff then raise exception 'HG_PARTY_ONLY: only the buyer or seller reports a problem' using errcode = '42501'; end if;
    if o.problem_at is not null then raise exception 'HG_FROZEN: a problem is already open on this deal' using errcode = '22023'; end if;
    if o.status in ('refunded', 'settled') then raise exception 'HG_FINISHED: this deal is over' using errcode = '22023'; end if;
    if o.status = 'paid' and v_side = v_me then perform horsegpt.tradingpost_problem(p_order, v_body);
    else
      update horsegpt.tradingpost_orders set problem_at = now(), problem_by = v_side, problem_reason = v_body where id = p_order;
      perform horsegpt.audit_write('market.order_problem', 'tradingpost_order', p_order::text, null, null, v_body);
    end if;
  elsif o.problem_at is null then raise exception 'HG_NOT_OPEN: no problem is open on this deal' using errcode = '22023'; end if;
  -- the adult's first words about a problem with a child were moved to the notes, and the parent told, by guard_quiet_words
  v_moved := coalesce(p_open and v_quiet and v_me = v_side, false);
  if not v_moved then insert into horsegpt.market_case_notes (order_id, by_user, staff, body) values (p_order, v_me, v_staff, v_body); end if;
  if v_minor is not null and v_side is distinct from v_minor and not v_moved then perform horsegpt.market_tell_parents(v_minor, 'There is a message about your child''s deal', '/market/deals/' || p_order, p_order, left(v_body, 200)); end if;
  if not (p_open and o.status = 'paid' and v_side = v_me) then
    perform horsegpt.notify(w.who, 'messages', 'deal_problem', case when p_open then 'A problem was reported on your deal' else 'A new note about the problem' end, case when w.who is distinct from v_minor or v_side is distinct from v_me then left(v_body, 200) end, '/market/deals/' || p_order, v_me, 'tradingpost_order', p_order) from unnest(array[o.buyer_id, o.seller_id]) w(who) where w.who <> v_me;
  end if;
end $$;

-- "It's sorted" from the person who reported it, or "ask HorseGPT" from either side once they had time to talk.
create or replace function horsegpt.market_case_move(p_order uuid, p_sorted boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.tradingpost_orders%rowtype; v_hours integer := horsegpt.setting_int('deal_talk_hours', 72); r record; v_side uuid;
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  v_side := horsegpt.market_acts_for(o.buyer_id, o.seller_id);
  if o.id is null or v_side is null then raise exception 'HG_NOT_FOUND: deal' using errcode = '22023'; end if;
  if o.problem_at is null then raise exception 'HG_NOT_OPEN: no problem is open on this deal' using errcode = '22023'; end if;
  if p_sorted then
    if v_side <> o.problem_by then raise exception 'HG_NOT_YOURS: the person who reported it says when it is sorted' using errcode = '42501'; end if;
    update horsegpt.tradingpost_orders set problem_at = null, problem_by = null, problem_reason = null, staff_asked_at = null where id = p_order;
    perform horsegpt.audit_write('market.problem_sorted', 'tradingpost_order', p_order::text, jsonb_build_object('problem', o.problem_reason), null, null);
    perform horsegpt.notify(case when v_side = o.buyer_id then o.seller_id else o.buyer_id end, 'messages', 'deal_problem', 'The problem is sorted', null, '/market/deals/' || p_order, v_me, 'tradingpost_order', p_order);
    return;
  end if;
  if o.problem_at > now() - make_interval(hours => v_hours) then raise exception 'HG_TOO_SOON: % hours to talk it over first', v_hours using errcode = '22023'; end if;
  update horsegpt.tradingpost_orders set staff_asked_at = coalesce(staff_asked_at, now()) where id = p_order;
  for r in select a.user_id from horsegpt.admins a loop perform horsegpt.notify(r.user_id, 'account', 'deal_staff', 'A deal needs a decision', left(o.problem_reason, 200), '/market/desk', null, 'tradingpost_order', p_order); end loop;
end $$;

-- Staff finish a problem on a deal paid outside HorseGPT: no money here to move, so the answer is written down for both.
create or replace function horsegpt.market_case_close(p_order uuid, p_words text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.tradingpost_orders%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null or o.problem_at is null then raise exception 'HG_NOT_FOUND: deal' using errcode = '22023'; end if;
  if o.status <> 'open' then raise exception 'HG_USE_DECIDE: this one was paid by card, so release it or refund it' using errcode = '22023'; end if;
  if v_me in (o.buyer_id, o.seller_id) then raise exception 'HG_OWN_ORDER: another admin decides your own sale' using errcode = '42501'; end if;
  if btrim(coalesce(p_words, '')) = '' then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  insert into horsegpt.market_case_notes (order_id, by_user, staff, body) values (p_order, v_me, true, left(btrim(p_words), 2000));
  update horsegpt.tradingpost_orders set problem_at = null, problem_by = null, problem_reason = null, staff_asked_at = null where id = p_order;
  perform horsegpt.audit_write('market.case_close', 'tradingpost_order', p_order::text, jsonb_build_object('problem', o.problem_reason), null, p_words);
  perform horsegpt.notify(w.who, 'account', 'order_decided', 'HorseGPT answered the problem on your deal', left(p_words, 500), '/market/deals/' || p_order, null, 'tradingpost_order', p_order) from unnest(array[o.buyer_id, o.seller_id]) w(who);
end $$;

-- ---------- Card payments (test cards only) and refunds ----------
create or replace function horsegpt.record_market_payment(p_session text, p_order uuid, p_payer uuid, p_cents integer, p_currency text, p_intent text)
returns text language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype; v_ok boolean;
begin
  if not horsegpt.flag_on('market_card_pay') then return 'off'; end if;
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null or o.buyer_id is distinct from p_payer then return 'no_order'; end if;
  v_ok := o.status = 'open' and o.cancelled_at is null and o.done_at is null and o.amount_cents = p_cents and lower(p_currency) = 'usd';
  insert into horsegpt.market_payments (order_id, payer_id, amount_cents, currency, stripe_session_id, payment_intent, status)
  values (p_order, p_payer, p_cents, lower(p_currency), p_session, p_intent, case when v_ok then 'paid' else 'extra' end) on conflict (stripe_session_id) do nothing;
  if not found then return 'duplicate'; end if;
  if not v_ok then return 'extra'; end if;
  update horsegpt.tradingpost_orders set status = 'paid', sent_money_at = now(), got_money_at = now() where id = p_order;
  perform horsegpt.notify(o.seller_id, 'account', 'deal_paid', 'The buyer paid by card. Hand it over next', null, case when o.kind = 'shop' then '/shop/manage' else '/market/deals/' || p_order end, p_payer, 'tradingpost_order', p_order);
  return 'paid';
end $$;

-- Staff give the buyer their money back. A card payment is sent back by the server next; a settled sale is also undone in the books here.
create or replace function horsegpt.tradingpost_refund(p_order uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.tradingpost_orders%rowtype; v_card boolean;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null then raise exception 'HG_NOT_FOUND: order' using errcode = '22023'; end if;
  if v_me in (o.buyer_id, o.seller_id) then raise exception 'HG_OWN_ORDER: another admin decides your own sale' using errcode = '42501'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if o.status not in ('paid', 'settled') then raise exception 'HG_NOT_PAID: there is no payment here to give back' using errcode = '22023'; end if;
  v_card := exists (select 1 from horsegpt.market_payments p where p.order_id = p_order and p.status = 'paid');
  if o.status = 'settled' then perform horsegpt.lane4_reverse_ledger(p_order, p_reason); end if;
  update horsegpt.tradingpost_orders set refund_due_at = coalesce(refund_due_at, now()), refund_reason = left(btrim(p_reason), 1000), released_at = null, released_by = null, status = case when v_card and o.status = 'paid' then 'paid' else 'refunded' end where id = p_order;
  perform horsegpt.audit_write('market.order_refund', 'tradingpost_order', p_order::text, jsonb_build_object('status', o.status, 'problem', o.problem_reason), jsonb_build_object('card', v_card), p_reason);
  if not v_card then perform horsegpt.market_refund_done(p_order); end if;
  return case when v_card then 'send' else 'refunded' end;
end $$;

create or replace function horsegpt.market_refund_done(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype;
begin
  update horsegpt.tradingpost_orders set status = 'refunded', problem_at = null, problem_by = null, staff_asked_at = null where id = p_order returning * into o;
  update horsegpt.affiliate_ledger set status = 'reversed' where tx_id = p_order and status in ('held', 'payable');
  perform horsegpt.market_deal_reopen(o.listing_uuid, 'withdrawn');
  perform horsegpt.notify(o.buyer_id, 'account', 'order_refunded', 'Your money is on its way back', o.refund_reason, '/market/deals/' || p_order, null, 'tradingpost_order', p_order);
  perform horsegpt.notify(o.seller_id, 'account', 'order_refunded', 'The buyer got their money back', o.refund_reason, '/market/deals/' || p_order, null, 'tradingpost_order', p_order);
end $$;

-- The card company says a payment was given back in full.
create or replace function horsegpt.refund_market_payment(p_intent text)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0;
begin
  for r in update horsegpt.market_payments p set status = 'refunded', refunded_at = now() from (select x.id, x.status was from horsegpt.market_payments x where x.payment_intent = p_intent and x.status in ('paid', 'extra') for update) b where p.id = b.id returning p.order_id, b.was loop
    v_n := v_n + 1;
    if r.was = 'paid' then perform horsegpt.market_refund_done(r.order_id); end if;
  end loop;
  return v_n;
end $$;

-- A sale waiting for its refund can't be released or settled.
create or replace function horsegpt.guard_refund_due()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.refund_due_at is not null and (new.released_at is not null or (new.status = 'settled' and old.status <> 'settled')) then raise exception 'HG_REFUNDING: this sale is being refunded' using errcode = '22023'; end if;
  return new;
end $$;
create trigger tradingpost_refund_guard before update on horsegpt.tradingpost_orders for each row execute function horsegpt.guard_refund_due();

-- The fee for one sale: its own kind's when Admin set one, or the marketplace fee.
create or replace function horsegpt.market_fee_bps(p_order uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select least(greatest(split_part(x, '=', 2)::int, 0), 5000) from unnest(string_to_array(replace(coalesce(horsegpt.setting('market_fee_kinds') #>> '{}', ''), ' ', ''), ';')) x
                    where x ~ '^[a-z_]+=[0-9]{1,5}$' and split_part(x, '=', 1) = case when o.kind = 'ad' then coalesce(horsegpt.listing_section(l.kind, l.details), 'ad') else o.kind end limit 1), horsegpt.setting_int('marketplace_fee_bps'), 0)
    from horsegpt.tradingpost_orders o left join horsegpt.listings l on l.id = o.listing_uuid where o.id = p_order;
$$;

-- Settling: the fee can differ by kind, and nobody's name is signed for them. The rest is unchanged.
CREATE OR REPLACE FUNCTION horsegpt.lane4_settle_marketplace_sale(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare o horsegpt.tradingpost_orders%rowtype;
declare v_paper uuid;
declare v_entry uuid;
declare v_uid uuid := (select auth.uid());
declare v_fee integer;
declare v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null then
    raise exception 'HG_NOT_FOUND: order' using errcode = '22023';
  end if;
  if v_uid is not null and v_uid is distinct from o.seller_id and not horsegpt.is_admin() then
    raise exception 'HG_FORBIDDEN: settle' using errcode = '42501';
  end if;
  if v_uid is null and v_role is distinct from 'service_role' and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'HG_FORBIDDEN: settle' using errcode = '42501';
  end if;
  if o.status = 'settled' then
    select id into v_entry from horsegpt.barnledger_entries where source_order_id = p_order;
    select id into v_paper from horsegpt.dealpapers where order_id = p_order;
    return jsonb_build_object(
      'order_id', p_order, 'barnledger_entry', v_entry, 'dealpaper_id', v_paper,
      'seller_payout_held', true, 'idempotent', true
    );
  end if;
  if o.status is distinct from 'paid' then
    raise exception 'HG_NOT_PAID: only a paid order can be settled' using errcode = '22023';
  end if;
  update horsegpt.tradingpost_orders set status = 'settled' where id = p_order and status = 'paid';
  insert into horsegpt.pay_accounts (owner_id, kind, onboarding_gate, payouts_held)
  values (o.seller_id, 'seller', 1, true)
  on conflict (owner_id, kind) do nothing;
  v_fee := round(o.amount_cents::numeric * horsegpt.market_fee_bps(p_order) / 10000)::integer;
  perform horsegpt.lane4_post_ledger(p_order, 'cash:buyer', 'payable:seller', o.amount_cents - v_fee);
  if v_fee > 0 then
    perform horsegpt.lane4_post_ledger(p_order, 'cash:buyer', 'income:marketplace_fee', v_fee);
  end if;
  insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on, source_order_id, memo)
  values (o.seller_id, o.horse_uuid, 'sale', o.amount_cents, current_date, p_order, 'TradingPost settled sale')
  on conflict do nothing
  returning id into v_entry;
  -- One pool a sale, from the fee, to the four people above the buyer, the same as Learn sales.
  if v_fee > 0 then
    perform horsegpt.lane4_accrue_tiers(p_order, o.buyer_id, v_fee);
  end if;
  perform horsegpt.lane4_enqueue_outbox(
    'marketplace_order_settled',
    'settle-' || p_order::text,
    jsonb_build_object('order_id', p_order, 'buyer_id', o.buyer_id, 'seller_id', o.seller_id, 'gross_cents', o.amount_cents)
  );
  perform horsegpt.lane4_enqueue_outbox(
    'sale_paid',
    'sale-' || p_order::text,
    jsonb_build_object('order_id', p_order, 'gross_cents', o.amount_cents, 'item_kind', 'marketplace')
  );
  -- The bill of sale is only signed by the people it names, so a sale without one gets a draft to sign.
  select d.id into v_paper from horsegpt.dealpapers d where d.order_id = p_order;
  if v_paper is null then
    insert into horsegpt.dealpapers (owner_id, counterparty_id, horse_uuid, kind, status, order_id)
    values (o.seller_id, o.buyer_id, o.horse_uuid, 'bill_of_sale', 'draft', p_order) returning id into v_paper;
    perform horsegpt.market_paper_fill(v_paper);
  end if;
  update horsegpt.tradingpost_orders set done_at = coalesce(done_at, now()) where id = p_order;
  perform horsegpt.market_deal_sold(p_order);
  if o.horse_uuid is not null then
    update core.graph_edges
       set valid_to = now(), is_active = false
     where from_uuid = o.horse_uuid
       and relation_type = 'owned_by'
       and is_active
       and valid_to is null;
    insert into core.graph_edges (
      from_uuid, from_type, relation_type, to_uuid, to_type, valid_from, provenance_kind, visibility_scope, metadata
    ) values (
      o.horse_uuid, 'animal', 'owned_by', o.buyer_id, 'person', now(), 'verified', 'members',
      jsonb_build_object('share_bps', 10000, 'source', 'tradingpost_settle')
    )
    on conflict do nothing;
  end if;
  return jsonb_build_object(
    'order_id', p_order,
    'barnledger_entry', v_entry,
    'dealpaper_id', v_paper,
    'seller_payout_held', true,
    'idempotent', false
  );
end $$;

-- ---------- Visits, trials and vet checks ----------
create or replace function horsegpt.market_visit_ask(p_listing uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l horsegpt.listings%rowtype; v_id uuid; v_max integer := horsegpt.setting_int('deal_visits_per_day', 20); v_at timestamptz := (p ->> 'starts_at')::timestamptz; v_end timestamptz := nullif(p ->> 'ends_at', '')::timestamptz;
begin
  l := horsegpt.market_may_buy(p_listing);
  if btrim(concat(p ->> 'who', p ->> 'note')) <> '' and horsegpt.market_quiet_me(v_me, l.seller_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if coalesce(p ->> 'kind', '') not in ('visit', 'trial', 'vet_check') or v_at is null or v_at < now() or v_at > now() + interval '1 year' or v_end <= v_at then raise exception 'HG_BAD_TIME: pick a day and time to come' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.market_visits v where v.buyer_id = v_me and v.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % a day', v_max using errcode = '54000'; end if;
  if horsegpt.is_minor_account(v_me) and horsegpt.market_tell_parents(v_me, 'Your child asked to go and see something for sale', '/market/parent', p_listing) = 0 then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
  insert into horsegpt.market_visits (listing_id, buyer_id, seller_id, kind, starts_at, ends_at, who, note) values (p_listing, v_me, l.seller_id, p ->> 'kind', v_at, v_end, nullif(left(btrim(coalesce(p ->> 'who', '')), 160), ''), nullif(left(btrim(coalesce(p ->> 'note', '')), 1000), '')) returning id into v_id;
  perform horsegpt.notify(l.seller_id, 'messages', 'visit_ask', case p ->> 'kind' when 'trial' then 'A buyer asks for a trial' when 'vet_check' then 'A buyer asks for a vet check' else 'A buyer wants to come and see it' end, l.title, '/market/offers#visits', v_me, 'market_visit', v_id);
  if horsegpt.is_minor_account(l.seller_id) and horsegpt.market_quiet(v_me, l.seller_id) then perform horsegpt.market_tell_parents(l.seller_id, 'A buyer wants to come and see what your child sells', '/market/parent', v_id, left(concat_ws('. ', nullif(btrim(p ->> 'who'), ''), nullif(btrim(p ->> 'note'), '')), 200)); end if;
  return v_id;
end $$;

create or replace function horsegpt.market_visit_answer(p_visit uuid, p_answer text, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v horsegpt.market_visits%rowtype; v_seller boolean; v_paper uuid; v_title text; v_side uuid; v_other uuid;
begin
  select * into v from horsegpt.market_visits where id = p_visit for update;
  v_side := horsegpt.market_acts_for(v.buyer_id, v.seller_id);
  v_seller := v_side is distinct from v.buyer_id and (v_side = v.seller_id or horsegpt.listing_is_mine(v.listing_id));
  if v.id is null or not horsegpt.is_member() or not coalesce(v_seller or v_side = v.buyer_id, false) then raise exception 'HG_NOT_FOUND: visit' using errcode = '22023'; end if;
  if btrim(coalesce(p_note, '')) <> '' and horsegpt.market_quiet_me(v.buyer_id, v.seller_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if v.status not in ('asked', 'yes') then raise exception 'HG_ANSWERED: this was already answered' using errcode = '22023'; end if;
  if p_answer in ('yes', 'no') and (not v_seller or v.status <> 'asked') then raise exception 'HG_THEIR_TURN: the seller answers this one' using errcode = '42501'; end if;
  if p_answer not in ('yes', 'no', 'called_off') then raise exception 'HG_BAD_KIND: answer' using errcode = '22023'; end if;
  update horsegpt.market_visits set status = p_answer, answer = coalesce(nullif(left(btrim(coalesce(p_note, '')), 1000), ''), answer) where id = p_visit;
  select l.title into v_title from horsegpt.listings l where l.id = v.listing_id;
  if p_answer = 'yes' and v.kind = 'trial' then
    insert into horsegpt.dealpapers (owner_id, counterparty_id, kind, status, visit_id) values (v.seller_id, v.buyer_id, 'contract', 'draft', p_visit) returning id into v_paper;
    perform horsegpt.market_paper_fill(v_paper);
  end if;
  v_other := case when v_seller then v.buyer_id else v.seller_id end;
  if horsegpt.is_minor_account(v_other) and horsegpt.market_quiet(v.buyer_id, v.seller_id) then perform horsegpt.market_tell_parents(v_other, 'An answer about your child''s visit', '/market/parent', p_visit, left(btrim(p_note), 200)); end if;
  perform horsegpt.notify(v_other, 'messages', 'visit_answer', case p_answer when 'yes' then 'Your visit is set' when 'no' then 'That time does not work' else 'The visit was called off' end, v_title, coalesce('/deal-papers/' || v_paper, '/market/offers#visits'), v_me, 'market_visit', p_visit);
  return v_paper;
end $$;

-- My visits, or with p_kids those of my linked children.
create or replace function horsegpt.market_visits_list(p_kids boolean default false)
returns table (id uuid, listing_id uuid, title text, kind text, starts_at timestamptz, ends_at timestamptz, who text, note text, status text, answer text, mine boolean, other_label text, paper_id uuid) language sql stable security definer set search_path = '' as $$
  select v.id, l.id, l.title, v.kind, v.starts_at, v.ends_at, case when not x.quiet then v.who end, case when not x.quiet then v.note when coalesce(v.who, v.note, v.answer) is not null then horsegpt.market_quiet_line() end, v.status, case when not x.quiet then v.answer end, x.buying, case when x.buying then horsegpt.member_label(l.seller_id, l.profile_id) else horsegpt.member_label(v.buyer_id, null) end,
         (select d.id from horsegpt.dealpapers d where d.visit_id = v.id and (d.status = 'signed' or not x.quiet))
    from horsegpt.market_visits v join horsegpt.listings l on l.id = v.listing_id
    cross join lateral (select horsegpt.market_quiet_me(v.buyer_id, v.seller_id) quiet, case when p_kids then horsegpt.is_my_child(v.buyer_id) else v.buyer_id = (select auth.uid()) end buying) x
   where horsegpt.is_member() and (x.buying or case when p_kids then horsegpt.is_my_child(v.seller_id) and v.buyer_id <> (select auth.uid()) else horsegpt.listing_is_mine(l.id) end) and v.starts_at > now() - interval '60 days' order by v.starts_at desc limit 100;
$$;

-- ---------- Reading deals ----------
create or replace function horsegpt.market_deals_list(p_order uuid, p_cases boolean)
returns table (id uuid, kind text, listing_id uuid, title text, photo_path text, horse_id uuid, amount_cents integer, deposit_cents integer, terms text, status text, side text, other_id uuid, other_name text, other_minor boolean, created_at timestamptz, deposit_at timestamptz, sent_money_at timestamptz, got_money_at timestamptz,
               handed_at timestamptz, got_item_at timestamptz, done_at timestamptz, cancelled_at timestamptz, cancel_reason text, cancel_asked_at timestamptz, cancel_asked_mine boolean, quiet boolean, released_at timestamptz, problem_at timestamptz, problem_mine boolean, problem_reason text, staff_asked_at timestamptz, refund_due_at timestamptz, refund_reason text, paper_id uuid, paper_status text, reviewed boolean, handover text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.kind, o.listing_uuid, coalesce(l.title, 'Shop order'), l.photos -> 0 ->> 'path', o.horse_uuid, o.amount_cents, o.deposit_cents, coalesce(o.terms, case when not z.quiet and horsegpt.market_quiet(o.buyer_id, o.seller_id) then d.terms end), o.status, case x.me when o.buyer_id then 'buyer' when o.seller_id then 'seller' else case when z.side is not null then 'parent' else 'staff' end end,
         case when x.me = o.buyer_id then o.seller_id else o.buyer_id end, case when x.me in (o.buyer_id, o.seller_id) then horsegpt.safe_name(case when x.me = o.buyer_id then o.seller_id else o.buyer_id end) else horsegpt.safe_name(o.seller_id) || ' to ' || horsegpt.safe_name(o.buyer_id) end,
         horsegpt.is_minor_account(case when x.me = o.buyer_id then o.seller_id else o.buyer_id end), o.created_at, o.deposit_at, o.sent_money_at, o.got_money_at, o.handed_at, o.got_item_at, o.done_at, o.cancelled_at, o.cancel_reason, o.cancel_asked_at, o.cancel_asked_by = z.side, z.quiet, o.released_at, o.problem_at, o.problem_by = z.side, o.problem_reason, o.staff_asked_at, o.refund_due_at, o.refund_reason,
         case when d.status = 'signed' or not z.quiet then d.id end, d.status, exists (select 1 from horsegpt.seller_reviews r where r.listing_id = o.listing_uuid and r.reviewer_id = x.me),
         (select t.status from horsegpt.animal_transfers t where t.animal_id = o.horse_uuid and t.to_user = o.buyer_id and t.created_at >= o.created_at order by t.created_at desc limit 1)
    from horsegpt.tradingpost_orders o cross join (select (select auth.uid()) me) x left join horsegpt.listings l on l.id = o.listing_uuid left join horsegpt.dealpapers d on d.order_id = o.id
    cross join lateral (select horsegpt.market_acts_for(o.buyer_id, o.seller_id) side, horsegpt.market_quiet_me(o.buyer_id, o.seller_id) quiet) z
   where horsegpt.is_member() and (p_order is null or o.id = p_order)
     and case when coalesce(p_cases, false) then horsegpt.is_admin() and (exists (select 1 from horsegpt.market_payments p where p.order_id = o.id and p.status = 'paid' and o.refund_due_at is not null) or o.problem_at is not null and (o.status = 'paid' or o.staff_asked_at is not null)) else x.me in (o.buyer_id, o.seller_id) or (p_order is not null and (horsegpt.is_admin() or z.side is not null)) end
   order by o.created_at desc limit 100;
$$;

create or replace function horsegpt.market_case_list(p_order uuid)
returns table (id uuid, body text, by_name text, mine boolean, staff boolean, created_at timestamptz) language sql stable security definer set search_path = '' as $$
  select n.id, case when not n.staff and horsegpt.case_note_quiet(n.order_id, n.by_user) then horsegpt.market_quiet_line() else n.body end, case when n.staff then 'HorseGPT' else horsegpt.safe_name(n.by_user) end, n.by_user = (select auth.uid()), n.staff, n.created_at from horsegpt.market_case_notes n where n.order_id = p_order and horsegpt.in_market_deal(p_order) order by n.created_at limit 200;
$$;

-- The horse itself changes hands through My Horses, where co-owners are asked too.
create or replace function horsegpt.market_hand_over(p_order uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype; v_id uuid;
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order;
  if o.id is null or o.seller_id is distinct from (select auth.uid()) or o.horse_uuid is null then raise exception 'HG_NOT_FOUND: deal' using errcode = '22023'; end if;
  if o.cancelled_at is not null or o.status = 'refunded' or o.refund_due_at is not null or (o.got_money_at is null and o.status = 'open') then raise exception 'HG_BAD_STEP: say you have the money first' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.animal_transfers t where t.animal_id = o.horse_uuid and t.to_user = o.buyer_id and t.status = 'pending') then raise exception 'HG_ANSWERED: the buyer already has this to answer' using errcode = '22023'; end if;
  select t.transfer_id into v_id from horsegpt.animal_transfer_offer(o.horse_uuid, o.buyer_id, current_date, 'Marketplace sale') t;
  return v_id;
end $$;

-- ---------- Reviews need a finished deal ----------
CREATE OR REPLACE FUNCTION horsegpt.can_review_listing(p_listing uuid, p_seller uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select horsegpt.is_member() and p_seller <> (select auth.uid()) and exists (
    select 1 from horsegpt.tradingpost_orders o where o.listing_uuid = p_listing and o.buyer_id = (select auth.uid()) and o.seller_id = p_seller
      and ((o.done_at is not null and o.done_at > now() - make_interval(days => horsegpt.setting_int('deal_review_days', 60))) or (o.status = 'settled' and o.created_at > now() - make_interval(days => horsegpt.setting_int('deal_review_days', 60)))));
$$;

-- What each of my ads brought in.
create or replace function horsegpt.my_ad_numbers()
returns table (listing_id uuid, saves integer, questions integer, offers integer, best_cents integer, waiting integer, can_top boolean, still boolean, parent_ok text, held boolean, taken boolean) language sql stable security definer set search_path = '' as $$
  select l.id, (select count(*)::int from horsegpt.listing_saves s where s.listing_id = l.id), (select count(*)::int from horsegpt.listing_questions q where q.listing_id = l.id and q.hidden_at is null),
         (select count(*)::int from horsegpt.market_offers o where o.listing_id = l.id and o.from_buyer and o.sent_at is not null), (select max(o.amount_cents) from horsegpt.market_offers o where o.listing_id = l.id and o.from_buyer and o.status = 'open' and o.expires_at > now()),
         (select count(*)::int from horsegpt.listing_questions q where q.listing_id = l.id and q.hidden_at is null and q.answer is null),
         l.status = 'active' and greatest(l.bumped_at, l.live_at, l.created_at) < now() - make_interval(days => horsegpt.setting_int('ad_bump_days', 7)), l.nudged_at is not null, l.parent_ok, l.held_at is not null, l.hidden_at is not null
    from horsegpt.listings l where l.seller_id = (select auth.uid()) or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id)) order by l.created_at desc limit 200;
$$;

-- The first reply a seller wrote ahead, for a buyer who already got in touch.
create or replace function horsegpt.listing_first_reply(p_listing uuid)
returns text language sql stable security definer set search_path = '' as $$
  select p.auto_reply from horsegpt.listing_private p where p.listing_id = p_listing and exists (select 1 from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id where i.listing_id = p_listing and i.buyer_id = (select auth.uid()) and not horsegpt.market_quiet(l.seller_id, i.buyer_id));
$$;

-- Messages about an ad. New here: a child's ad is answered by their parent. The rest is unchanged.
CREATE OR REPLACE FUNCTION horsegpt.listing_contact(p_listing uuid, p_kind text, p_body text, p_offer_cents bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_me uuid := (select auth.uid()); v_l horsegpt.listings%rowtype; v_thread uuid; v_id uuid; v_text text;
  v_body text := btrim(coalesce(p_body, '')); v_to uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.listings l where l.id = p_listing;
  if not found or not horsegpt.can_view_listing(p_listing) or v_l.status <> 'active' or v_l.expires_at <= now() then
    raise exception 'HG_NOT_FOUND: this ad is not open' using errcode = '22023';
  end if;
  if v_l.seller_id = v_me or horsegpt.listing_is_mine(p_listing) then
    raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_l.seller_id) then
    raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('question', 'trial', 'offer', 'visit') then
    raise exception 'HG_BAD_KIND: pick question, trial, offer or visit' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'HG_BAD_BODY: write a message (up to 2000 characters)' using errcode = '22023';
  end if;
  if p_kind = 'offer' and (p_offer_cents is null or p_offer_cents < 1 or p_offer_cents > 10000000000) then
    raise exception 'HG_BAD_OFFER: enter your offer' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_inquiries i where i.buyer_id = v_me and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('seller_messages_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % messages to sellers a day; try again tomorrow', horsegpt.setting_int('seller_messages_per_day', 20) using errcode = '54000';
  end if;
  -- A buyer writes to the parent of a seller under 18, never to the child.
  v_to := v_l.seller_id;
  if horsegpt.is_minor_account(v_l.seller_id) and not horsegpt.is_linked_parent(v_me, v_l.seller_id) then
    select a.user_id into v_to from horsegpt_lockbox.links m join horsegpt_lockbox.guardian_links g on g.minor_link = m.link_id
      join horsegpt_lockbox.links a on a.link_id = g.guardian_link where m.user_id = v_l.seller_id and g.approved_at is not null and g.ended_at is null and a.user_id <> v_me order by g.approved_at limit 1;
    if v_to is null then raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501'; end if;
  end if;
  v_thread := horsegpt.dm_open(v_to);   -- raises HG_DM_NOT_ALLOWED (blocked, youth rule, unavailable)
  v_text := case p_kind when 'question' then 'Question' when 'trial' then 'Trial request' when 'offer' then 'Offer'
                        else 'Visit request' end
            || ' about your ad "' || v_l.title || '"'
            || case when p_kind = 'offer' then ': $' || to_char(p_offer_cents / 100.0, 'FM999,999,999,990.00') else '' end
            || chr(10) || chr(10) || v_body;
  perform horsegpt.dm_send(v_thread, left(v_text, 4000), '[]'::jsonb,
    case when v_l.animal_id is not null then jsonb_build_object('kind', 'animal', 'id', v_l.animal_id) end);
  insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body, offer_cents, dm_thread_id)
  values (p_listing, v_me, p_kind, v_body, case when p_kind = 'offer' then p_offer_cents end, v_thread)
  returning id into v_id;
  insert into horsegpt.sales_leads (created_by, barn_id, animal_id, buyer_name, buyer_user_id, source, status, listing_ref, notes)
  values (v_l.seller_id, null, v_l.animal_id, left(horsegpt.member_label(v_me, null), 120), v_me, 'HorseGPT market',
          case p_kind when 'offer' then 'offer' when 'visit' then 'visit' when 'trial' then 'visit' else 'new' end,
          p_listing, case when v_to <> v_l.seller_id then horsegpt.market_quiet_line() else left(v_body, 2000) end);
  return v_id;
end $$;

-- What a linked parent sees of their child on the Marketplace.
create or replace function horsegpt.guardian_teen_market(p_teen uuid)
returns table (kind text, at timestamptz, title text, link text, sub text, state text, cents bigint, who text, wrote text, note text, answer text) language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.guardian_teen_link(p_teen) is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), horsegpt.guardian_teen_link(p_teen), 'activity');
  -- wrote: which side wrote the note. The other side wrote the answer.
  return query select x.* from (
    select 'ad' kind, l.created_at at, l.title, '/market/' || l.id link, null::text sub, l.status::text state, l.price_cents::bigint cents, null::text who, null::text wrote, null::text note, null::text answer from horsegpt.listings l where l.seller_id = p_teen
    union all select case when o.buyer_id = p_teen then 'offer' else 'offer_in' end, o.created_at, l.title, '/market/' || l.id, null, o.status, o.amount_cents::bigint, null, case when o.from_buyer then 'buyer' else 'seller' end, o.note, null from horsegpt.market_offers o join horsegpt.listings l on l.id = o.listing_id where p_teen in (o.buyer_id, o.seller_id)
    union all select case when o.buyer_id = p_teen then 'bought' else 'sold' end, o.created_at, coalesce(l.title, 'Shop order'), '/market/deals/' || o.id, null, null, o.amount_cents::bigint, horsegpt.safe_name(case when o.buyer_id = p_teen then o.seller_id else o.buyer_id end), null, null, null from horsegpt.tradingpost_orders o left join horsegpt.listings l on l.id = o.listing_uuid where p_teen in (o.buyer_id, o.seller_id)
    union all select 'question', q.created_at, l.title, '/market/' || l.id, null, null, null, null, 'buyer', q.body, q.answer from horsegpt.listing_questions q join horsegpt.listings l on l.id = q.listing_id where p_teen in (q.asked_by, l.seller_id)
    union all select 'wanted', w.created_at, w.title, '/market/wanted', null, null, null, null, 'buyer', w.body, null from horsegpt.market_wants w where w.user_id = p_teen
    union all select 'visit', v.created_at, l.title, '/market/' || l.id, v.kind, v.status, null, v.who, 'buyer', v.note, v.answer from horsegpt.market_visits v join horsegpt.listings l on l.id = v.listing_id where p_teen in (v.buyer_id, v.seller_id)) x order by x.at desc limit 200;
end $$;

revoke all on function horsegpt.market_parent_first(uuid, uuid), horsegpt.market_ask_parent(uuid), horsegpt.case_note_quiet(uuid, uuid), horsegpt.guard_quiet_words(), horsegpt.in_market_deal(uuid), horsegpt.market_paper_name(uuid), horsegpt.market_paper_words(text, jsonb), horsegpt.market_paper_fill(uuid), horsegpt.deal_paper_terms(uuid, text, text), horsegpt.deal_paper_sign(uuid, text, text), horsegpt.market_deal_open(uuid, uuid, bigint, text, uuid, uuid, integer, text), horsegpt.market_may_buy(uuid), horsegpt.market_offer_make(uuid, bigint, text, bigint), horsegpt.market_offer_tell(uuid), horsegpt.market_offer_answer(uuid, text, bigint, text), horsegpt.market_offer_parent(uuid, boolean), horsegpt.market_buy(uuid, uuid, bigint), horsegpt.market_special_send(uuid, bigint), horsegpt.market_offers_list(uuid), horsegpt.market_deal_step(uuid, text), horsegpt.market_deal_sold(uuid), horsegpt.market_deal_cancel(uuid, text), horsegpt.market_deal_reopen(uuid, text), horsegpt.market_case_say(uuid, text, boolean), horsegpt.market_case_move(uuid, boolean), horsegpt.market_case_close(uuid, text), horsegpt.record_market_payment(text, uuid, uuid, integer, text, text), horsegpt.tradingpost_refund(uuid, text), horsegpt.market_refund_done(uuid), horsegpt.refund_market_payment(text), horsegpt.guard_refund_due(), horsegpt.market_fee_bps(uuid), horsegpt.market_visit_ask(uuid, jsonb), horsegpt.market_visit_answer(uuid, text, text), horsegpt.market_visits_list(boolean), horsegpt.market_deals_list(uuid, boolean), horsegpt.market_case_list(uuid), horsegpt.market_hand_over(uuid), horsegpt.my_ad_numbers(), horsegpt.listing_first_reply(uuid), horsegpt.guardian_teen_market(uuid) from public, anon, authenticated;
grant execute on function horsegpt.case_note_quiet(uuid, uuid), horsegpt.in_market_deal(uuid), horsegpt.deal_paper_terms(uuid, text, text), horsegpt.deal_paper_sign(uuid, text, text), horsegpt.market_offer_make(uuid, bigint, text, bigint), horsegpt.market_offer_answer(uuid, text, bigint, text), horsegpt.market_offer_parent(uuid, boolean), horsegpt.market_buy(uuid, uuid, bigint), horsegpt.market_special_send(uuid, bigint), horsegpt.market_offers_list(uuid), horsegpt.market_deal_step(uuid, text), horsegpt.market_deal_cancel(uuid, text), horsegpt.market_case_say(uuid, text, boolean), horsegpt.market_case_move(uuid, boolean), horsegpt.market_case_close(uuid, text), horsegpt.tradingpost_refund(uuid, text), horsegpt.market_visit_ask(uuid, jsonb), horsegpt.market_visit_answer(uuid, text, text), horsegpt.market_visits_list(boolean), horsegpt.market_deals_list(uuid, boolean), horsegpt.market_case_list(uuid), horsegpt.market_hand_over(uuid), horsegpt.my_ad_numbers(), horsegpt.listing_first_reply(uuid), horsegpt.guardian_teen_market(uuid) to authenticated;
grant execute on function horsegpt.record_market_payment(text, uuid, uuid, integer, text, text), horsegpt.refund_market_payment(text), horsegpt.market_fee_bps(uuid) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('market_offers', 'id', '{id}', 'listing_offer_order', 'market_offer', null, null, 'buyer_id', 'belongs_to', true, true, 'An offer on an ad, made a node when first looked up'),
  ('market_saver_prices', 'id', '{id}', 'listing_offer_order', 'market_saver_price', null, null, null, 'belongs_to', true, true, 'A special price for people who saved an ad, made a node when first looked up'),
  ('market_visits', 'id', '{id}', 'listing_offer_order', 'market_visit', null, null, 'buyer_id', 'belongs_to', true, true, 'A visit, trial or vet check, made a node when first looked up'),
  ('market_case_notes', 'id', '{id}', 'listing_offer_order', 'market_case_note', null, null, 'by_user', 'belongs_to', true, true, 'A note about a problem with a deal, made a node when first looked up'),
  ('market_payments', 'id', '{id}', 'listing_offer_order', 'market_payment', null, null, 'payer_id', 'belongs_to', true, true, 'A test card payment for a deal, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger market_offers_node after delete on horsegpt.market_offers for each row execute function core.sync_node_trigger();
create trigger market_saver_prices_node after delete on horsegpt.market_saver_prices for each row execute function core.sync_node_trigger();
create trigger market_visits_node after delete on horsegpt.market_visits for each row execute function core.sync_node_trigger();
create trigger market_case_notes_node after delete on horsegpt.market_case_notes for each row execute function core.sync_node_trigger();
create trigger market_payments_node after delete on horsegpt.market_payments for each row execute function core.sync_node_trigger();
