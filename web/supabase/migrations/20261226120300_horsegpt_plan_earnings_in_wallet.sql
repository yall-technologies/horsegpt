-- The wallet also counts what a member earned from plans people they invited paid for. Practice sales are left out.
-- A sale that was refunded has its own minus line in plan_affiliate_earnings, so the totals come out right.
-- Undo: web/supabase/undo/UNDO_20261226120300_horsegpt_plan_earnings_in_wallet.sql
create or replace function horsegpt.cash_earnings(p_user uuid)
returns table(id uuid, cents integer, what text, state text, at timestamptz, ready_on date)
language sql stable security definer set search_path = '' as $$
  select a.id, a.amount_cents, 'Someone you invited paid for something',
         case when a.status = 'paid' then 'paid' when a.status = 'payable' or a.hold_until <= now() then 'ready' else 'waiting' end, a.created_at, a.hold_until::date
    from horsegpt.affiliate_ledger a where a.payee_id = p_user and a.status in ('held', 'payable', 'paid')
  union all
  select e.id, e.net_cents, e.item_title,
         case when e.paid_out_at is not null then 'paid' when e.available_on <= current_date then 'ready' else 'waiting' end, e.created_at, e.available_on
    from horsegpt.creator_earnings e where e.payee_id = p_user and not e.test_mode
  union all
  select l.id, l.amount_cents, 'Someone you invited paid for something',
         case when l.paid_out_at is not null then 'paid' when l.available_on <= current_date then 'ready' else 'waiting' end, l.created_at, l.available_on
    from horsegpt.learn_affiliate_earnings l where l.payee_id = p_user and not l.test_mode
  union all
  select l.id, l.amount_cents, case when l.entry_kind = 'sale' then 'Someone you invited paid for something' else 'A payment by someone you invited was refunded' end,
         case when l.paid_out_at is not null then 'paid' when l.available_on <= current_date then 'ready' else 'waiting' end, l.created_at, l.available_on
    from horsegpt.plan_affiliate_earnings l where l.payee_id = p_user and not l.test_mode and l.amount_cents <> 0;
$$;
revoke all on function horsegpt.cash_earnings(uuid) from public, anon, authenticated;
