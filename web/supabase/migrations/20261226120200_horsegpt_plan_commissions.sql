-- What each person earns when somebody they invited pays for a plan: the settled share (a third of net, split 40/30/20/10 over four levels),
-- held for the settled days, and taken back exactly when the sale is refunded or charged back. Kept beside the Learn lines, in the same shape.
-- Also: a member's own list of those lines, how many people joined through them, and the wording for sharing.
-- Undo: web/supabase/undo/UNDO_20261226120200_horsegpt_plan_commissions.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('invite_disclosure', '"I may earn from subscriptions on HorseGPT."'::jsonb, false, true, 'The honest line added to every invite a member shares, because they can earn from it.', 'text', null, null, 200, false, 'Earning notice on invites', 'Invites', null),
  ('invite_posts', '["I keep my horses'' records, care dates and results in HorseGPT, and I can ask it anything about them. It''s free. Here''s my invite.", "One place for Coggins, shots, shoeing dates and show entries, and it tells me before they''re due. Join me on HorseGPT.", "Look up a horse''s results and pedigree and ask questions in plain words. HorseGPT is invite-only, so use my link."]'::jsonb, false, true, 'Ready-made words members can share with their invite link. A list of short posts.', 'json', null, null, 4000, false, 'Ready-made invite posts', 'Invites', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'invites-affiliates', s.category, s.value_kind, jsonb_strip_nulls(jsonb_build_object('max_length', s.max_length)), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('invite_disclosure', 'invite_posts')
on conflict (key) do nothing;

create table if not exists horsegpt.plan_affiliate_earnings (
  id uuid primary key default gen_random_uuid(),
  sale_event_id uuid not null,  -- horsegpt.sale_events.row_uuid; sale events are never changed or removed
  invoice_id uuid references horsegpt.invoices(id) on delete set null,
  tier smallint not null check (tier between 1 and 4),
  affiliate_id uuid references auth.users(id) on delete set null,
  payee_id uuid,
  buyer_id uuid references auth.users(id) on delete set null,
  entry_kind text not null check (entry_kind in ('sale', 'refund', 'chargeback')),
  plan_slug text,
  net_cents integer not null,
  pool_bps integer not null check (pool_bps between 0 and 10000),
  tier_bps integer not null check (tier_bps between 0 and 10000),
  before_bps integer not null check (before_bps between 0 and 10000),
  amount_cents integer not null,
  currency text not null default 'usd',
  payout_route text not null default 'member' check (payout_route in ('member', 'parent')),
  available_on date not null,
  test_mode boolean not null,
  payout_id text,
  paid_out_at timestamptz,
  created_at timestamptz not null default now(),
  unique (sale_event_id, tier),
  constraint plan_affiliate_earnings_sign check ((entry_kind = 'sale' and amount_cents >= 0) or (entry_kind <> 'sale' and amount_cents <= 0))
);
create index if not exists plan_affiliate_earnings_affiliate_idx on horsegpt.plan_affiliate_earnings (affiliate_id, created_at desc);
create index if not exists plan_affiliate_earnings_payee_idx on horsegpt.plan_affiliate_earnings (payee_id);
create index if not exists plan_affiliate_earnings_buyer_idx on horsegpt.plan_affiliate_earnings (buyer_id);
create index if not exists plan_affiliate_earnings_invoice_idx on horsegpt.plan_affiliate_earnings (invoice_id);
alter table horsegpt.plan_affiliate_earnings enable row level security;
alter table horsegpt.plan_affiliate_earnings force row level security;
revoke all on horsegpt.plan_affiliate_earnings from public, anon, authenticated;
grant select (id, tier, affiliate_id, payee_id, entry_kind, amount_cents, currency, payout_route, available_on, test_mode, paid_out_at, created_at) on horsegpt.plan_affiliate_earnings to authenticated;  -- never who paid, or for what
create policy plan_affiliate_earnings_read on horsegpt.plan_affiliate_earnings for select to authenticated
  using (affiliate_id = (select auth.uid()) or payee_id = (select auth.uid()) or horsegpt.is_admin());
insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('plan_affiliate_earnings', 'id', '{id}', 'financial_ledger_entry', 'plan_affiliate_earning', null, null, null, 'belongs_to', true, false, 'What a member earns when somebody they invited pays for a plan')
on conflict (home_table) do nothing;
create trigger plan_affiliate_earnings_node after insert or delete or update of sale_event_id, affiliate_id, buyer_id on horsegpt.plan_affiliate_earnings for each row execute function core.sync_node_trigger();
create trigger plan_affiliate_earnings_payee before insert on horsegpt.plan_affiliate_earnings for each row execute function horsegpt.set_payee('affiliate_id', 'route');

create or replace function horsegpt._plan_commission(p_event uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare e horsegpt.sale_events%rowtype; i horsegpt.invoices%rowtype; v_sale uuid; v_pool_bps int; v_tiers jsonb; v_bps int; v_before int := 0;
  v_test boolean; v_hold int; v_back int; v_want int; v_n int := 0; r record;
begin
  select * into e from horsegpt.sale_events x where x.row_uuid = p_event;
  select * into i from horsegpt.invoices x where x.id = e.invoice_id;
  if i.id is null or i.net_cents is null or i.gross_cents < 1 or e.account_id is null then return 0; end if;  -- net isn't known yet: the lines are made when it is
  perform pg_advisory_xact_lock(hashtextextended('plan_commission:' || i.id::text, 0));
  v_test := not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'stripe_live_mode'), false);
  if e.kind = 'sale' then
    v_pool_bps := least(greatest(horsegpt.setting_int('learn_affiliate_pool_bps', 3333), 0), 10000);
    v_tiers := coalesce((select s.value from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps'), '[4000, 3000, 2000, 1000]'::jsonb);
    v_hold := horsegpt.setting_int('learn_earnings_hold_days', 14);
    for r in select u.tier, u.user_id from horsegpt.paying_upline(e.account_id, 4) u order by u.tier loop
      v_bps := least(greatest(coalesce((v_tiers ->> (r.tier - 1))::int, 0), 0), 10000);
      insert into horsegpt.plan_affiliate_earnings (sale_event_id, invoice_id, tier, affiliate_id, buyer_id, entry_kind, plan_slug, net_cents, pool_bps, tier_bps, before_bps, amount_cents, currency, available_on, test_mode)
      values (e.row_uuid, i.id, r.tier, r.user_id, e.account_id, 'sale', e.plan_slug, greatest(i.net_cents, 0), v_pool_bps, v_bps, least(v_before, 10000),
              horsegpt.affiliate_tier_cents(round(greatest(i.net_cents, 0)::numeric * v_pool_bps / 10000)::int, v_before, v_bps), e.currency, (e.occurred_at at time zone 'UTC')::date + v_hold, v_test)
      on conflict (sale_event_id, tier) do nothing;
      v_before := v_before + v_bps; v_n := v_n + 1;
    end loop;
    return v_n;
  end if;
  -- Money went back: take the same part from the same people, all of it when all of it went back, and never more than they were given.
  select x.row_uuid into v_sale from horsegpt.sale_events x where x.invoice_id = i.id and x.kind = 'sale' order by x.created_at limit 1;
  select least(coalesce(sum(x.amount_cents), 0), i.gross_cents) into v_back from horsegpt.sale_events x where x.invoice_id = i.id and x.kind <> 'sale' and (x.created_at, x.id) <= (e.created_at, e.id);
  for r in select l.*, (select coalesce(-sum(t.amount_cents), 0) from horsegpt.plan_affiliate_earnings t where t.invoice_id = i.id and t.tier = l.tier and t.entry_kind <> 'sale') as taken
             from horsegpt.plan_affiliate_earnings l where l.sale_event_id = v_sale order by l.tier loop
    v_want := case when v_back >= i.gross_cents then r.amount_cents
                   else least(r.amount_cents, horsegpt.affiliate_tier_cents(round(r.net_cents::numeric * v_back / i.gross_cents * r.pool_bps / 10000)::int, r.before_bps, r.tier_bps)) end;
    insert into horsegpt.plan_affiliate_earnings (sale_event_id, invoice_id, tier, affiliate_id, buyer_id, entry_kind, plan_slug, net_cents, pool_bps, tier_bps, before_bps, amount_cents, currency, available_on, test_mode)
    values (e.row_uuid, i.id, r.tier, r.affiliate_id, r.buyer_id, e.kind, r.plan_slug, r.net_cents, r.pool_bps, r.tier_bps, r.before_bps, least(0, r.taken - v_want), r.currency, r.available_on, r.test_mode)
    on conflict (sale_event_id, tier) do nothing;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function horsegpt._plan_commission_on_event()
returns trigger language plpgsql security definer set search_path = '' as $$
begin perform horsegpt._plan_commission(new.row_uuid); return null; end $$;
create trigger sale_events_commission after insert on horsegpt.sale_events for each row execute function horsegpt._plan_commission_on_event();

create or replace function horsegpt._plan_commission_on_net()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt._plan_commission(x.row_uuid) from (select e.row_uuid from horsegpt.sale_events e where e.invoice_id = new.id order by (e.kind <> 'sale'), e.created_at, e.id) x;
  return null;
end $$;
create trigger invoices_commission after update of net_cents on horsegpt.invoices for each row when (old.net_cents is null and new.net_cents is not null) execute function horsegpt._plan_commission_on_net();

-- The same event as before for the affiliate ledger, now with each level's amount, the way Learn sales already send it.
CREATE OR REPLACE FUNCTION horsegpt.emit_sale_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_inviter uuid; v_invite uuid; v_kind text; v_inv horsegpt.invoices%rowtype; v_test boolean; v_shares jsonb;
begin
  v_kind := case new.kind when 'sale' then 'sale_paid' else new.kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = new.account_id;
  select * into v_inv from horsegpt.invoices i where i.id = new.invoice_id;
  -- The webhook refuses live-mode Stripe events today, so this is true until the 'stripe_live_mode' setting is on.
  v_test := not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'stripe_live_mode'), false);
  select jsonb_agg(jsonb_build_object('tier', l.tier, 'yalls_id', l.affiliate_id, 'amount_cents', l.amount_cents, 'payout_route', l.payout_route) order by l.tier)
    into v_shares from horsegpt.plan_affiliate_earnings l where l.sale_event_id = new.row_uuid;
  perform horsegpt.emit_event(v_kind, v_kind || ':' || new.stripe_ref,
    horsegpt.affiliate_payload(v_invite, v_inviter, new.account_id, jsonb_build_object(
      'gross_cents', case when new.kind = 'sale' then coalesce(v_inv.gross_cents, new.amount_cents) else new.amount_cents end,
      'fee_cents', case when new.kind = 'sale' then v_inv.fee_cents end,
      'tax_cents', case when new.kind = 'sale' then v_inv.tax_cents end,
      'net_cents', case when new.kind = 'sale' then v_inv.net_cents end,
      'currency', new.currency, 'plan', new.plan_slug,
      'invoice_id', new.invoice_id, 'stripe_invoice_id', v_inv.stripe_invoice_id,
      'stripe_id', new.stripe_ref, 'test_mode', v_test,
      'paid_upline', (select coalesce(jsonb_agg(jsonb_build_object('tier', u.tier, 'yalls_id', u.user_id) order by u.tier), '[]'::jsonb)
                       from horsegpt.paying_upline(new.account_id, 4) u))
      || case when v_shares is null then '{}'::jsonb else jsonb_build_object('affiliate_tiers', v_shares) end), new.occurred_at);
  return null;
end $function$
;

-- Everything a member has earned from people they invited, from plans and from Learn, newest first. Nobody is named: only the level.
create or replace function horsegpt.my_invite_earnings(p_limit integer default 100)
returns table (id uuid, tier integer, what text, amount_cents integer, currency text, state text, ready_on date, test_mode boolean, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.tier::int, l.what, l.amount_cents, l.currency,
         case when l.entry_kind <> 'sale' then 'taken_back' when l.paid_out_at is not null then 'paid' when l.available_on <= current_date then 'ready' else 'waiting' end,
         l.available_on, l.test_mode, l.created_at
    from (select p.id, p.tier, 'plan' as what, p.amount_cents, p.currency, p.entry_kind, p.paid_out_at, p.available_on, p.test_mode, p.created_at from horsegpt.plan_affiliate_earnings p where p.affiliate_id = (select auth.uid())
          union all
          select a.id, a.tier, a.source_kind, a.amount_cents, a.currency, a.entry_kind, a.paid_out_at, a.available_on, a.test_mode, a.created_at from horsegpt.learn_affiliate_earnings a where a.affiliate_id = (select auth.uid())) l
   where horsegpt.is_member() and l.amount_cents <> 0
   order by l.created_at desc, l.tier limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

create or replace function horsegpt.my_invite_program()
returns jsonb language sql stable security definer set search_path = '' as $$
  with recursive down as (
    select a.user_id, 1 as d from horsegpt.accounts a where a.invited_by = (select auth.uid()) and a.status <> 'closed'
    union all select a.user_id, down.d + 1 from horsegpt.accounts a join down on a.invited_by = down.user_id where down.d < 4 and a.status <> 'closed'),
  lines as (
    select p.amount_cents, p.paid_out_at, p.available_on, p.test_mode from horsegpt.plan_affiliate_earnings p where p.affiliate_id = (select auth.uid())
    union all select a.amount_cents, a.paid_out_at, a.available_on, a.test_mode from horsegpt.learn_affiliate_earnings a where a.affiliate_id = (select auth.uid()))
  select case when horsegpt.is_member() then jsonb_build_object(
    'levels', (select jsonb_agg(jsonb_build_object('level', g.n, 'people', (select count(*) from down where down.d = g.n),
                 'share_pct', round((horsegpt.setting_int('learn_affiliate_pool_bps', 3333)::numeric / 10000) * coalesce((t.v ->> (g.n - 1))::numeric, 0) / 100, 1)) order by g.n)
                 from generate_series(1, 4) g(n), (select s.value as v from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps') t),
    'waiting_cents', (select coalesce(sum(l.amount_cents) filter (where l.paid_out_at is null and l.available_on > current_date), 0) from lines l where not l.test_mode),
    'ready_cents', (select coalesce(sum(l.amount_cents) filter (where l.paid_out_at is null and l.available_on <= current_date), 0) from lines l where not l.test_mode),
    'paid_cents', (select coalesce(sum(l.amount_cents) filter (where l.paid_out_at is not null), 0) from lines l where not l.test_mode),
    'test_cents', (select coalesce(sum(l.amount_cents), 0) from lines l where l.test_mode),
    'hold_days', horsegpt.setting_int('learn_earnings_hold_days', 14),
    'to_parent', horsegpt.parent_paid((select auth.uid())),
    'followers', (select count(*) from horsegpt.follows f where f.target_kind = 'member' and f.target_id = (select auth.uid())),
    'disclosure', (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'invite_disclosure'),
    'posts', (select s.value from horsegpt.system_settings s where s.key = 'invite_posts')) end;
$$;

-- Pages this member may invite somebody onto the team of.
create or replace function horsegpt.my_team_pages()
returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name from horsegpt.profiles p where horsegpt.is_member() and p.kind::text in ('farm', 'business', 'trainer', 'event', 'producer', 'organization') and p.hidden_at is null
     and (p.owner_id = (select auth.uid()) or horsegpt.is_team_admin(p.id)) order by p.name limit 100;
$$;

create or replace function horsegpt.invite_set_label(p_id uuid, p_label text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.invite_links i set label = nullif(left(btrim(coalesce(p_label, '')), 60), '') where i.id = p_id and i.created_by = (select auth.uid()) and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_FOUND: that is not your invite' using errcode = '42501'; end if;
end $$;

revoke all on function horsegpt._plan_commission(uuid), horsegpt._plan_commission_on_event(), horsegpt._plan_commission_on_net(), horsegpt.my_invite_earnings(integer), horsegpt.my_invite_program(),
  horsegpt.my_team_pages(), horsegpt.invite_set_label(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.my_invite_earnings(integer), horsegpt.my_invite_program(), horsegpt.my_team_pages(), horsegpt.invite_set_label(uuid, text) to authenticated;
