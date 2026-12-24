-- Before a member's bid counts there is a hold on their card; a bidder tied to the seller is flagged for staff; open sale pages hear
-- about a new price at once. Additive. Undo: supabase/undo/UNDO_20261224135000_horsegpt_auction_bid_guards.sql
-- A hold is never a charge: nothing here takes money, and the server only talks to Stripe in test mode. Changes no sale, lot or bid.
create table if not exists horsegpt.auction_card_holds (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null,
  bidder_id uuid not null,
  payment_intent_id text not null unique check (payment_intent_id ~ '^pi_[A-Za-z0-9_]{6,200}$'),
  hold_cents bigint not null check (hold_cents > 0),
  status text not null default 'held' check (status in ('held', 'released')),
  held_until timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_auction_card_holds_bidder on horsegpt.auction_card_holds (bidder_id, auction_id);
create index if not exists idx_auction_card_holds_auction on horsegpt.auction_card_holds (auction_id) where status = 'held';
alter table horsegpt.auction_card_holds enable row level security;
alter table horsegpt.auction_card_holds force row level security;
drop policy if exists auction_card_holds_mine on horsegpt.auction_card_holds;
create policy auction_card_holds_mine on horsegpt.auction_card_holds for select to authenticated
  using (bidder_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.auction_card_holds from public, anon, authenticated;
grant select on horsegpt.auction_card_holds to authenticated;
grant select, insert, update, delete on horsegpt.auction_card_holds to service_role;

create table if not exists horsegpt.auction_bid_flags (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null,
  lot_id uuid not null,
  bidder_id uuid not null,
  seller_id uuid not null,
  ties text[] not null check (cardinality(ties) > 0),
  review text not null default 'waiting' check (review in ('waiting', 'cleared', 'stopped')),
  created_at timestamptz not null default now(),
  unique (lot_id, bidder_id)
);
create index if not exists idx_auction_bid_flags_waiting on horsegpt.auction_bid_flags (created_at) where review = 'waiting';
create index if not exists idx_auction_bid_flags_auction on horsegpt.auction_bid_flags (auction_id);
create index if not exists idx_auction_bid_flags_bidder on horsegpt.auction_bid_flags (bidder_id);
create index if not exists idx_auction_bid_flags_seller on horsegpt.auction_bid_flags (seller_id);
alter table horsegpt.auction_bid_flags enable row level security;
alter table horsegpt.auction_bid_flags force row level security;
drop policy if exists auction_bid_flags_admin on horsegpt.auction_bid_flags;
create policy auction_bid_flags_admin on horsegpt.auction_bid_flags for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.auction_bid_flags from public, anon, authenticated;
grant select on horsegpt.auction_bid_flags to authenticated;
grant select, insert, update, delete on horsegpt.auction_bid_flags to service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('auction_card_hold', '"on"'::jsonb, false, true, 'on: a bid needs a hold on the bidder''s card for that sale. off: anyone signed in can bid.', 'text', null, null, 3, false, 'Card hold before a bid', 'Marketplace', null),
  ('auction_hold_cents', '10000'::jsonb, false, true, 'How much is held on a bidder''s card for one sale. It is let go when the sale ends, never charged.', 'integer', 100, 1000000, null, false, 'Size of the card hold', 'Marketplace', 'cents'),
  ('auction_hold_days', '6'::jsonb, false, true, 'How long a card hold counts before the bidder has to make a new one. Banks let a hold go after 7 days.', 'integer', 1, 6, null, false, 'How long a card hold counts', 'Marketplace', 'days'),
  ('auction_tie_check', '"flag"'::jsonb, false, true, 'flag: staff are shown bids from someone tied to the seller. off: ties are not looked for.', 'text', null, null, 4, false, 'Bidders tied to the seller', 'Marketplace', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'marketplace', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key in ('auction_card_hold', 'auction_hold_cents', 'auction_hold_days', 'auction_tie_check')
on conflict (key) do nothing;

create or replace function horsegpt.auction_holds_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from horsegpt.system_settings where key = 'auction_card_hold'), 'on') <> 'off';
$$;

create or replace function horsegpt.auction_hold_ok(p_user uuid, p_auction uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.auction_card_holds h
                  where h.bidder_id = p_user and h.auction_id = p_auction and h.status = 'held' and h.held_until > now());
$$;

-- What the signed-in member's bid sheet needs to know. Empty for a sale they can't see.
create or replace function horsegpt.auction_hold_state(p_auction uuid)
returns table (needed boolean, held boolean, hold_cents integer) language sql stable security definer set search_path = '' as $$
  select horsegpt.auction_holds_on(), horsegpt.auction_hold_ok((select auth.uid()), p_auction), horsegpt.setting_int('auction_hold_cents')
   where horsegpt.can_view_auction(p_auction);
$$;

-- place_bid is the only way in to auction_bids. Rows it writes for the other bidder's top bid are not this member's bid.
create or replace function horsegpt.guard_bid_card()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.bidder_id = (select auth.uid()) and horsegpt.auction_holds_on()
     and not horsegpt.auction_hold_ok(new.bidder_id, (select l.auction_id from horsegpt.auction_lots l where l.id = new.lot_id)) then
    raise exception 'HG_CARD_HOLD: Your bid needs a hold on your card first. Nothing was bid.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists auction_bids_card on horsegpt.auction_bids;
create trigger auction_bids_card before insert on horsegpt.auction_bids for each row execute function horsegpt.guard_bid_card();

-- How a bidder is tied to a seller, in plain codes. Vets and farriers visit many barns, so they don't count as barn mates.
create or replace function horsegpt.auction_ties(p_bidder uuid, p_seller uuid, p_animal uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  with people as (
    select t.thing_uuid, t.owner_user_id from ident.things t
     where t.entity_type = 'person' and t.owner_user_id in (p_bidder, p_seller)
  ), links as (
    select e.from_uuid, e.to_uuid, e.relation_type from core.graph_edges e
     where e.is_active and (e.valid_to is null or e.valid_to > now())
       and e.relation_type in ('owned_by', 'boards_at', 'member_of')
       and (e.from_uuid in (select thing_uuid from people) or e.to_uuid in (select thing_uuid from people))
  ), horses as (
    select p.owner_user_id, k.from_uuid horse from links k join people p on p.thing_uuid = k.to_uuid where k.relation_type = 'owned_by'
  ), places as (
    select p.owner_user_id, k.to_uuid place from links k join people p on p.thing_uuid = k.from_uuid where k.relation_type in ('boards_at', 'member_of')
    union
    select h.owner_user_id, e.to_uuid from horses h join core.graph_edges e on e.from_uuid = h.horse
     where e.relation_type = 'boards_at' and e.is_active and (e.valid_to is null or e.valid_to > now())
  ), barns as (
    select m.user_id, m.barn_id from horsegpt.barn_members m
     where m.user_id in (p_bidder, p_seller) and m.accepted_at is not null and m.removed_at is null and m.role not in ('vet', 'farrier')
    union
    select pr.owner_id, pr.id from horsegpt.profiles pr where pr.owner_id in (p_bidder, p_seller)
  ), found (tie) as (
    select 'owns_this_horse' from horsegpt.horse_ownership_shares s where s.animal_id = p_animal and s.user_id = p_bidder and s.status = 'active'
    union
    select 'cares_for_this_horse' from horsegpt.horse_shares s
     where s.animal_id = p_animal and s.user_id = p_bidder and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
       and s.role in ('trainer', 'family', 'staff', 'manager')
    union
    select 'owns_a_horse_together' from horsegpt.horse_ownership_shares a join horsegpt.horse_ownership_shares b on b.animal_id = a.animal_id
     where a.user_id = p_bidder and b.user_id = p_seller and a.status = 'active' and b.status = 'active'
    union
    select 'owns_a_horse_together' from horses a join horses b on b.horse = a.horse where a.owner_user_id = p_bidder and b.owner_user_id = p_seller
    union
    select 'same_barn' from barns a join barns b on b.barn_id = a.barn_id where a.user_id = p_bidder and b.user_id = p_seller
    union
    select 'same_barn' from places a join places b on b.place = a.place where a.owner_user_id = p_bidder and b.owner_user_id = p_seller)
  select coalesce(array_agg(tie order by tie), '{}') from found where p_bidder <> p_seller;
$$;

-- A flag never stops or changes the bid, and the bidder isn't told: plenty of people honestly buy from a barn mate. Staff look and decide.
create or replace function horsegpt.flag_tied_bid()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_lot record; v_party uuid; v_ties text[];
begin
  if new.bidder_id is distinct from (select auth.uid())
     or coalesce((select value #>> '{}' from horsegpt.system_settings where key = 'auction_tie_check'), 'flag') = 'off'
     or exists (select 1 from horsegpt.auction_bid_flags f where f.lot_id = new.lot_id and f.bidder_id = new.bidder_id) then
    return null;
  end if;
  select l.auction_id, a.host_id, ad.seller_id, ad.animal_id into v_lot
    from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id join horsegpt.listings ad on ad.id = l.listing_id
   where l.id = new.lot_id;
  foreach v_party in array array[v_lot.seller_id, v_lot.host_id] loop
    v_ties := horsegpt.auction_ties(new.bidder_id, v_party, v_lot.animal_id);
    if cardinality(v_ties) > 0 then
      insert into horsegpt.auction_bid_flags (auction_id, lot_id, bidder_id, seller_id, ties)
      values (v_lot.auction_id, new.lot_id, new.bidder_id, v_party, v_ties) on conflict (lot_id, bidder_id) do nothing;
      return null;
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists auction_bids_ties on horsegpt.auction_bids;
create trigger auction_bids_ties after insert on horsegpt.auction_bids for each row execute function horsegpt.flag_tied_bid();

-- Staff's answer: the bid is fine, or the lot is stopped and everyone in it is told. Logged with the reason.
create or replace function horsegpt.admin_bid_flag_decide(p_flag uuid, p_action text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_flag horsegpt.auction_bid_flags%rowtype; v_title text; v_person uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide this' using errcode = '42501'; end if;
  if p_action not in ('clear', 'stop') then raise exception 'HG_BAD_ACTION' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < coalesce(horsegpt.setting_int('audit_reason_min'), 1) then
    raise exception 'HG_REASON: write a reason' using errcode = '22023';
  end if;
  update horsegpt.auction_bid_flags set review = case when p_action = 'stop' then 'stopped' else 'cleared' end
   where id = p_flag and review = 'waiting' returning * into v_flag;
  if v_flag.id is null then raise exception 'HG_NOT_OPEN: already decided' using errcode = '22023'; end if;
  if p_action = 'stop' then
    perform set_config('horsegpt.allow_auction_system', 'on', true);
    update horsegpt.auction_lots set status = 'withdrawn' where id = v_flag.lot_id and status in ('open', 'sold');
    perform set_config('horsegpt.allow_auction_system', 'off', true);
    select a.title into v_title from horsegpt.auctions a where a.id = v_flag.auction_id;
    for v_person in select b.bidder_id from horsegpt.auction_bids b where b.lot_id = v_flag.lot_id
                    union select a.host_id from horsegpt.auctions a where a.id = v_flag.auction_id
                    union select v_flag.seller_id loop
      perform horsegpt.notify(v_person, 'safety', 'auction_lot_stopped', 'HorseGPT stopped a lot', v_title || '. Bids on it no longer count and nobody owes anything.',
        '/auctions/' || v_flag.auction_id, null, 'auction_lot', v_flag.lot_id);
    end loop;
  end if;
  perform horsegpt.audit_write('auction_bid_flag_' || p_action, 'auction_lot', v_flag.lot_id::text, jsonb_build_object('review', 'waiting', 'ties', to_jsonb(v_flag.ties)),
    jsonb_build_object('review', p_action), p_reason);
end $$;

-- Server only: the card was held at Stripe for this member and this sale.
create or replace function horsegpt.svc_auction_hold_save(p_user uuid, p_auction uuid, p_payment_intent text, p_cents bigint)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.auction_card_holds (auction_id, bidder_id, payment_intent_id, hold_cents, held_until)
  select a.id, p_user, p_payment_intent, p_cents, now() + make_interval(days => coalesce(horsegpt.setting_int('auction_hold_days'), 1))
    from horsegpt.auctions a where a.id = p_auction
  on conflict (payment_intent_id) do nothing;
$$;

-- Server only: holds to let go, because the sale is over or the hold ran out.
create or replace function horsegpt.svc_auction_holds_due(p_limit integer)
returns table (payment_intent_id text) language sql stable security definer set search_path = '' as $$
  select h.payment_intent_id from horsegpt.auction_card_holds h left join horsegpt.auctions a on a.id = h.auction_id
   where h.status = 'held' and (a.id is null or a.status in ('closed', 'cancelled') or h.held_until <= now())
   order by h.created_at limit p_limit;
$$;

create or replace function horsegpt.svc_auction_hold_released(p_payment_intent text)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.auction_card_holds set status = 'released' where payment_intent_id = p_payment_intent;
$$;

-- Tells open pages of the sale the moment a lot changes. Only what every viewer of the lot already sees.
create or replace function horsegpt.auction_lot_live()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    execute 'select realtime.send($1, $2, $3, true)' using jsonb_build_object('lot_id', new.id, 'current_cents', new.current_cents,
      'bid_count', new.bid_count, 'ends_at', new.ends_at, 'status', new.status), 'lot', 'auction:' || new.auction_id;
  end if;
  return null;
end $$;
drop trigger if exists auction_lots_live on horsegpt.auction_lots;
create trigger auction_lots_live after update of current_cents, bid_count, ends_at, status on horsegpt.auction_lots
  for each row execute function horsegpt.auction_lot_live();

create or replace function horsegpt.can_watch_auction(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_topic ~ '^auction:[0-9a-f-]{36}$' then horsegpt.can_view_auction(substr(p_topic, 9)::uuid) else false end;
$$;
do $$ begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists horsegpt_watch_auction on realtime.messages;
    create policy horsegpt_watch_auction on realtime.messages for select to authenticated using (horsegpt.can_watch_auction((select realtime.topic())));
  end if;
end $$;

revoke all on function horsegpt.auction_holds_on(), horsegpt.auction_hold_ok(uuid, uuid), horsegpt.guard_bid_card(), horsegpt.auction_ties(uuid, uuid, uuid),
  horsegpt.flag_tied_bid(), horsegpt.auction_lot_live(), horsegpt.svc_auction_hold_save(uuid, uuid, text, bigint), horsegpt.svc_auction_holds_due(integer),
  horsegpt.svc_auction_hold_released(text), horsegpt.auction_hold_state(uuid), horsegpt.admin_bid_flag_decide(uuid, text, text), horsegpt.can_watch_auction(text)
  from public, anon, authenticated;
grant execute on function horsegpt.auction_hold_state(uuid), horsegpt.admin_bid_flag_decide(uuid, text, text), horsegpt.can_watch_auction(text) to authenticated;
grant execute on function horsegpt.svc_auction_hold_save(uuid, uuid, text, bigint), horsegpt.svc_auction_holds_due(integer), horsegpt.svc_auction_hold_released(text) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('auction_card_holds', 'id', '{id}', 'listing_offer_order', 'auction_card_hold', null, null, 'bidder_id', 'belongs_to', true, true, 'Card holds of bidders, made a node when first looked up'),
  ('auction_bid_flags', 'id', '{id}', 'listing_offer_order', 'auction_bid_flag', null, null, null, 'belongs_to', true, true, 'Bids staff should look at, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists auction_card_holds_node on horsegpt.auction_card_holds;
create trigger auction_card_holds_node after delete on horsegpt.auction_card_holds for each row execute function core.sync_node_trigger();
drop trigger if exists auction_bid_flags_node on horsegpt.auction_bid_flags;
create trigger auction_bid_flags_node after delete on horsegpt.auction_bid_flags for each row execute function core.sync_node_trigger();
