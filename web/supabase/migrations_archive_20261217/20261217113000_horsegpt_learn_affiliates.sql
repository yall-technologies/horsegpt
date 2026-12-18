-- 20261217113000 horsegpt_learn_affiliates
-- Kinnon 2026-12-16 06:38Z: paid Learn sales DO pay affiliates. 20% of HorseGPT's 20% platform fee goes to the buyer's
-- inviters, split over 4 tiers at 40/30/20/10 (the master app split). Example: $15 sale -> $3.00 fee -> $0.60 pool ->
-- $0.24 / $0.18 / $0.12 / $0.06. The creator's net does not change: the pool comes out of HorseGPT's fee.
-- Replaces the earlier "no affiliate commission on Learn sales" pick.
--
-- What it adds (schema horsegpt, Supabase project "HorseGPT APP"; never touches fleet_ops or mail)
--  * system_settings learn_affiliate_pool_bps (2000 = 20% of the fee) and learn_affiliate_tier_bps ([4000,3000,2000,1000]).
--  * learn_affiliate_earnings: one row per tier per creator_earnings row. Tier 1 = the buyer's inviter, tier 2 = that
--    member's inviter, and so on up to 4. A tier with nobody in it is not paid (that share stays with HorseGPT).
--    Refunds and chargebacks take back the same share from the same people, as negative rows.
--    Each row keeps the affiliate's age group and payout route: teens 13-17 are paid directly, under-13 -> 'parent'
--    (Kinnon 05:20Z). available_on = the sale's hold date. test_mode copied from the sale.
--  * The Learn sale/refund/chargeback now also goes out as a sale_paid / refund / chargeback event (outbound_events),
--    like plan sales, with source 'learn', the fee, the pool and each tier's share.
--  * Read-only Yalls Cash window yalls_id.learn_affiliate_earnings + svc_learn_affiliate_mark_paid_out (skips test rows).
--  * learn_my_affiliate_summary(): what the signed-in member earned from Learn sales by people they invited.
--
-- UNDO: web/supabase/undo/UNDO_20261217113000_horsegpt_learn_affiliates.sql (export learn_affiliate_earnings first).

-- 1. Settings
insert into horsegpt.system_settings (key, value, is_public, owner_only, description) values
  ('learn_affiliate_pool_bps', '2000'::jsonb, false, true,
   'Share of the Learn platform fee paid to affiliates, in basis points of the fee (2000 = 20%). Kinnon 2026-12-16 06:38Z.'),
  ('learn_affiliate_tier_bps', '[4000, 3000, 2000, 1000]'::jsonb, false, true,
   'How the Learn affiliate pool splits over tiers 1-4 (40/30/20/10). Kinnon 2026-12-16 06:38Z.')
on conflict (key) do nothing;

-- 2. Ledger
create table horsegpt.learn_affiliate_earnings (
  id uuid primary key default gen_random_uuid(),
  earning_id uuid not null references horsegpt.creator_earnings (id) on delete restrict,
  tier smallint not null check (tier between 1 and 4),
  affiliate_id uuid not null references auth.users (id) on delete restrict,
  buyer_id uuid references auth.users (id) on delete set null,
  entry_kind text not null check (entry_kind in ('sale', 'refund', 'chargeback')),
  source_kind text not null check (source_kind in ('course', 'video', 'membership')),
  platform_fee_cents int not null,
  pool_bps int not null check (pool_bps between 0 and 10000),
  pool_cents int not null,
  tier_bps int not null check (tier_bps between 0 and 10000),
  amount_cents int not null,
  currency text not null default 'usd',
  affiliate_age_group text not null check (affiliate_age_group in ('18_plus', '13_17', 'under_13', 'unknown')),
  payout_route text not null check (payout_route in ('member', 'parent')),
  available_on date not null,
  test_mode boolean not null,
  stripe_ref text not null,
  payout_id text,
  paid_out_at timestamptz,
  created_at timestamptz not null default now(),
  unique (earning_id, tier),
  constraint learn_affiliate_earnings_sign check ((entry_kind = 'sale') = (amount_cents >= 0) or amount_cents = 0)
);
create index learn_affiliate_earnings_affiliate_idx on horsegpt.learn_affiliate_earnings (affiliate_id, created_at desc);
create index learn_affiliate_earnings_due_idx on horsegpt.learn_affiliate_earnings (available_on) where payout_id is null;

alter table horsegpt.learn_affiliate_earnings enable row level security;
alter table horsegpt.learn_affiliate_earnings force row level security;
create policy learn_affiliate_earnings_select on horsegpt.learn_affiliate_earnings for select to authenticated
  using (affiliate_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.learn_affiliate_earnings from anon, authenticated;
grant select on horsegpt.learn_affiliate_earnings to authenticated;
grant all on horsegpt.learn_affiliate_earnings to service_role;

-- 3. Split on every new creator_earnings row (sale +, refund/chargeback -) and send the event
create or replace function horsegpt.learn_affiliate_split()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_pool_bps int; v_tiers jsonb; v_pool int; v_cur uuid; v_seen uuid[]; v_tier int := 0; v_bps int; v_amt int;
  v_age text; v_sale horsegpt.creator_earnings%rowtype; r record; v_list jsonb := '[]'::jsonb;
  v_inviter uuid; v_invite uuid; v_kind text;
begin
  if new.entry_kind = 'sale' then
    v_pool_bps := least(greatest(coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s
                                           where s.key = 'learn_affiliate_pool_bps'), 2000), 0), 10000);
    v_tiers := coalesce((select s.value from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps'),
                        '[4000, 3000, 2000, 1000]'::jsonb);
    v_pool := round(new.platform_fee_cents::numeric * v_pool_bps / 10000)::int;
    v_cur := new.buyer_id; v_seen := array[new.buyer_id];
    while v_tier < 4 and v_cur is not null loop
      select a.invited_by into v_cur from horsegpt.accounts a where a.user_id = v_cur;
      exit when v_cur is null or v_cur = any (v_seen);
      v_seen := v_seen || v_cur;
      v_tier := v_tier + 1;
      v_bps := least(greatest(coalesce((v_tiers ->> (v_tier - 1))::int, 0), 0), 10000);
      v_amt := round(v_pool::numeric * v_bps / 10000)::int;
      v_age := horsegpt.learn_age_group(v_cur);
      insert into horsegpt.learn_affiliate_earnings (earning_id, tier, affiliate_id, buyer_id, entry_kind, source_kind,
        platform_fee_cents, pool_bps, pool_cents, tier_bps, amount_cents, currency, affiliate_age_group, payout_route,
        available_on, test_mode, stripe_ref)
      values (new.id, v_tier, v_cur, new.buyer_id, 'sale', new.source_kind, new.platform_fee_cents, v_pool_bps, v_pool,
        v_bps, v_amt, new.currency, v_age, case when v_age = 'under_13' then 'parent' else 'member' end,
        new.available_on, new.test_mode, new.stripe_ref);
    end loop;
  else
    -- Take back from the same people, at the same shares, as the sale being refunded (latest sale of this purchase/membership).
    select ce.* into v_sale from horsegpt.creator_earnings ce
    where ce.entry_kind = 'sale' and coalesce(ce.purchase_id, ce.membership_id) = coalesce(new.purchase_id, new.membership_id)
      and ce.id <> new.id
    order by ce.created_at desc limit 1;
    if v_sale.id is not null then
      for r in select * from horsegpt.learn_affiliate_earnings x where x.earning_id = v_sale.id order by x.tier loop
        v_pool := round(new.platform_fee_cents::numeric * r.pool_bps / 10000)::int;
        v_amt := round(v_pool::numeric * r.tier_bps / 10000)::int;
        insert into horsegpt.learn_affiliate_earnings (earning_id, tier, affiliate_id, buyer_id, entry_kind, source_kind,
          platform_fee_cents, pool_bps, pool_cents, tier_bps, amount_cents, currency, affiliate_age_group, payout_route,
          available_on, test_mode, stripe_ref)
        values (new.id, r.tier, r.affiliate_id, new.buyer_id, new.entry_kind, new.source_kind, new.platform_fee_cents,
          r.pool_bps, v_pool, r.tier_bps, v_amt, new.currency, r.affiliate_age_group, r.payout_route,
          new.available_on, new.test_mode, new.stripe_ref);
      end loop;
    end if;
  end if;

  -- Event for Yalls Affiliates / Yalls Cash, same kinds as plan sales.
  select coalesce(jsonb_agg(jsonb_build_object('tier', x.tier, 'yalls_id', x.affiliate_id, 'amount_cents', x.amount_cents,
                                               'payout_route', x.payout_route) order by x.tier), '[]'::jsonb),
         max(x.pool_cents)
    into v_list, v_pool
  from horsegpt.learn_affiliate_earnings x where x.earning_id = new.id;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = new.buyer_id;
  v_kind := case new.entry_kind when 'sale' then 'sale_paid' else new.entry_kind end;
  perform horsegpt.emit_event(v_kind, v_kind || ':learn:' || new.stripe_ref,
    horsegpt.affiliate_payload(v_invite, v_inviter, new.buyer_id, jsonb_build_object(
      'source', 'learn', 'item_kind', new.source_kind, 'earning_id', new.id,
      'gross_cents', new.gross_cents, 'fee_cents', new.platform_fee_cents, 'net_cents', new.net_cents,
      'affiliate_pool_cents', coalesce(v_pool, 0), 'affiliate_tiers', v_list,
      'currency', new.currency, 'stripe_id', new.stripe_ref, 'test_mode', new.test_mode)), new.created_at);
  return null;
end $$;

create trigger creator_earnings_affiliate_split after insert on horsegpt.creator_earnings
  for each row execute function horsegpt.learn_affiliate_split();

-- 4. Member view: what I earned from Learn sales by people I invited (any tier)
create or replace function horsegpt.learn_my_affiliate_summary()
returns table (sales int, earned_cents bigint, pending_cents bigint, available_cents bigint, paid_out_cents bigint,
               pool_bps int, tier_bps jsonb, payout_route text, test_only boolean)
language sql stable security definer set search_path = '' as $$
  select count(*) filter (where x.entry_kind = 'sale')::int,
         coalesce(sum(x.amount_cents), 0),
         coalesce(sum(x.amount_cents) filter (where x.payout_id is null and x.available_on > current_date), 0),
         coalesce(sum(x.amount_cents) filter (where x.payout_id is null and x.available_on <= current_date), 0),
         coalesce(sum(x.amount_cents) filter (where x.payout_id is not null), 0),
         coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_affiliate_pool_bps'), 2000),
         coalesce((select s.value from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps'), '[4000, 3000, 2000, 1000]'::jsonb),
         case when horsegpt.learn_age_group((select auth.uid())) = 'under_13' then 'parent' else 'member' end,
         coalesce(bool_and(x.test_mode), true)
  from horsegpt.learn_affiliate_earnings x
  where x.affiliate_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- 5. Yalls Cash: read-only window + mark paid out (non-test, available rows only)
create or replace view yalls_id.learn_affiliate_earnings with (security_barrier = true) as
  select x.id as affiliate_earning_id, x.earning_id, x.tier, x.affiliate_id as yalls_id, a.member_no, x.entry_kind, x.source_kind,
         x.platform_fee_cents, x.pool_bps, x.pool_cents, x.tier_bps, x.amount_cents, x.currency, x.affiliate_age_group,
         x.payout_route, x.available_on, x.test_mode, x.stripe_ref, x.payout_id, x.paid_out_at, x.created_at
  from horsegpt.learn_affiliate_earnings x
  left join horsegpt.accounts a on a.user_id = x.affiliate_id;
revoke all on yalls_id.learn_affiliate_earnings from public, anon, authenticated;
grant select on yalls_id.learn_affiliate_earnings to yalls_id_reader;

-- Events window: also pass the Learn fields (ids + money only).
create or replace view yalls_id.events with (security_barrier = true) as
  select e.seq, e.kind, e.dedupe_key,
         coalesce((select jsonb_object_agg(k.key, k.value) from jsonb_each(e.payload) k
                   where k.key in ('schema_version', 'source_app', 'invite_id', 'yalls_id', 'member_no',
                                   'inviter_yalls_id', 'inviter_member_no', 'old_inviter_yalls_id', 'new_inviter_yalls_id',
                                   'changed_by_yalls_id', 'old_status', 'new_status', 'channel', 'expires_at',
                                   'gross_cents', 'fee_cents', 'tax_cents', 'net_cents', 'currency', 'plan',
                                   'invoice_id', 'stripe_invoice_id', 'stripe_id', 'test_mode',
                                   'source', 'item_kind', 'earning_id', 'affiliate_pool_cents', 'affiliate_tiers')), '{}'::jsonb) as payload,
         e.occurred_at
  from horsegpt.outbound_events e;
revoke all on yalls_id.events from public, anon, authenticated;
grant select on yalls_id.events to yalls_id_reader;

create or replace function horsegpt.svc_learn_affiliate_mark_paid_out(p_ids uuid[], p_payout_id text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if char_length(coalesce(p_payout_id, '')) < 3 then raise exception 'Payout id required' using errcode = '22023'; end if;
  update horsegpt.learn_affiliate_earnings set payout_id = p_payout_id, paid_out_at = now()
  where id = any (p_ids) and payout_id is null and available_on <= current_date and not test_mode;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- 6. Grants
revoke all on function horsegpt.learn_affiliate_split(), horsegpt.learn_my_affiliate_summary(),
  horsegpt.svc_learn_affiliate_mark_paid_out(uuid[], text) from public, anon;
revoke execute on function horsegpt.learn_affiliate_split(), horsegpt.svc_learn_affiliate_mark_paid_out(uuid[], text)
  from authenticated;
grant execute on function horsegpt.learn_my_affiliate_summary() to authenticated;
grant execute on function horsegpt.svc_learn_affiliate_mark_paid_out(uuid[], text) to service_role;

-- 7. Safety epilogue
alter table horsegpt.learn_affiliate_earnings enable row level security;
alter table horsegpt.learn_affiliate_earnings force row level security;
revoke all on table horsegpt.learn_affiliate_earnings from anon;
