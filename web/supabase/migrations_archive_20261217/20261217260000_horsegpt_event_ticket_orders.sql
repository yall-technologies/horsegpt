-- Card ticket sales (Stripe TEST mode): one row per paid Checkout session, so the buyer sees "My tickets"
-- and the people running the event see a sales list and count. Written only by the server (service role) from the
-- Stripe webhook and from the return page, both keyed on the Checkout session id (repeats change nothing).
-- Undo: supabase/undo/UNDO_20261217260000_horsegpt_event_ticket_orders.sql
create table if not exists horsegpt.event_ticket_orders (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events(id) on delete cascade,
  ticket_id uuid references horsegpt.event_ticket_types(id) on delete set null,
  ticket_name text not null,
  buyer_id uuid references auth.users(id) on delete set null,
  qty integer not null check (qty between 1 and 10),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'usd',
  stripe_session_id text not null unique check (stripe_session_id ~ '^cs_(test|live)_[A-Za-z0-9]+$'),
  payment_intent text,
  status text not null default 'paid' check (status in ('paid', 'refunded')),
  test_mode boolean not null default true,
  paid_at timestamptz not null default now(),
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists event_ticket_orders_event_idx on horsegpt.event_ticket_orders (event_id, paid_at desc);
create index if not exists event_ticket_orders_buyer_idx on horsegpt.event_ticket_orders (buyer_id, paid_at desc);
create index if not exists event_ticket_orders_pi_idx on horsegpt.event_ticket_orders (payment_intent) where payment_intent is not null;

alter table horsegpt.event_ticket_orders enable row level security;
alter table horsegpt.event_ticket_orders force row level security;
drop policy if exists event_ticket_orders_select on horsegpt.event_ticket_orders;
-- The buyer reads their own; the owner, secretary or scorer reads their event's sales. No writes from members.
create policy event_ticket_orders_select on horsegpt.event_ticket_orders for select to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.can_run_event(event_id));
revoke all on horsegpt.event_ticket_orders from anon, authenticated;
grant select on horsegpt.event_ticket_orders to authenticated;
grant all on horsegpt.event_ticket_orders to service_role;

-- Record one paid session. Takes the event from the ticket when the ticket still exists (metadata can't move a sale
-- to another event). Repeats keep the first row and only fill a missing payment_intent; a refund is never undone.
create or replace function horsegpt.record_ticket_order(
  p_session text, p_ticket uuid, p_event uuid, p_buyer uuid, p_qty integer, p_amount_cents integer,
  p_currency text, p_payment_intent text, p_name text, p_test boolean)
returns table (order_id uuid, inserted boolean)
language plpgsql security definer set search_path = '' as $$
declare v_event uuid; v_name text;
begin
  select t.event_id, t.name into v_event, v_name from horsegpt.event_ticket_types t where t.id = p_ticket;
  if v_event is not null and v_event <> p_event then raise exception 'ticket % is not on event %', p_ticket, p_event; end if;
  return query
  insert into horsegpt.event_ticket_orders as o
    (event_id, ticket_id, ticket_name, buyer_id, qty, amount_cents, currency, stripe_session_id, payment_intent, test_mode)
  values (coalesce(v_event, p_event), case when v_event is null then null else p_ticket end,
          coalesce(v_name, nullif(p_name, ''), 'Ticket'), p_buyer, p_qty, p_amount_cents, coalesce(nullif(p_currency, ''), 'usd'),
          p_session, p_payment_intent, coalesce(p_test, true))
  on conflict (stripe_session_id) do update set payment_intent = coalesce(o.payment_intent, excluded.payment_intent)
  returning o.id, (xmax = 0);
end $$;

-- Mark the sale refunded by its payment intent. Answers how many rows changed (0 = not a ticket sale).
create or replace function horsegpt.refund_ticket_order(p_payment_intent text)
returns integer language sql security definer set search_path = '' as $$
  with u as (
    update horsegpt.event_ticket_orders set status = 'refunded', refunded_at = coalesce(refunded_at, now())
    where payment_intent = p_payment_intent returning 1)
  select count(*)::int from u;
$$;
revoke all on function horsegpt.record_ticket_order(text, uuid, uuid, uuid, integer, integer, text, text, text, boolean),
  horsegpt.refund_ticket_order(text) from public, anon, authenticated;
grant execute on function horsegpt.record_ticket_order(text, uuid, uuid, uuid, integer, integer, text, text, text, boolean),
  horsegpt.refund_ticket_order(text) to service_role;
