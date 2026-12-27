-- One report over everything in a set of books, one searchable list, and costs found elsewhere in the app that aren't in the books yet.
-- Additive. Undo: supabase/undo/UNDO_20261226211500_horsegpt_money_reports.sql

create table if not exists horsegpt.money_skips (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_table text not null check (source_table ~ '^[a-z_]{2,60}$'),
  source_id uuid not null,
  created_at timestamptz not null default now(),
  unique (created_by, source_table, source_id)
);
comment on table horsegpt.money_skips is 'Costs the app offered to add to the books and the member said no to.';
alter table horsegpt.money_skips enable row level security;
alter table horsegpt.money_skips force row level security;
create policy money_skips_mine on horsegpt.money_skips for all to authenticated using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
revoke all on horsegpt.money_skips from public, anon, authenticated;
grant select, insert (created_by, source_table, source_id), delete on horsegpt.money_skips to authenticated;
grant select, insert, update, delete on horsegpt.money_skips to service_role;

-- Every line of money in and out of one set of books, a shared bill as one line per horse. Only the functions below call it, after they check who asks.
create or replace function horsegpt.money_all_lines(p_owner uuid, p_barn uuid, p_from date, p_to date)
returns table (ref_table text, ref_id uuid, on_day date, direction text, category_id uuid, kind text, animal_id uuid, cents bigint, business_cents bigint)
language sql stable security definer set search_path = '' as $$
  with cat as (select c.id, c.category_key, c.kind from horsegpt.barnledger_categories c where c.owner_id is null),
  pays as (
    select p.id, p.invoice_id, p.paid_on, sum(p.amount_cents) over w upto, sum(p.amount_cents) over w - p.amount_cents before
      from horsegpt.invoice_payments p join horsegpt.client_invoices i on i.id = p.invoice_id where p_barn is not null and i.barn_id = p_barn
    window w as (partition by p.invoice_id order by p.paid_on, p.created_at, p.id)),
  lines as (
    select l.invoice_id, l.animal_id, l.source_kind, sum(l.amount_cents) over w upto, sum(l.amount_cents) over w - l.amount_cents before, sum(l.amount_cents) over (partition by l.invoice_id) total
      from horsegpt.invoice_lines l join horsegpt.client_invoices i on i.id = l.invoice_id where p_barn is not null and i.barn_id = p_barn
    window w as (partition by l.invoice_id order by l.created_at, l.id))
  select 'expenses', e.id, e.spent_on, 'out',
         coalesce(e.category_id, (select c.id from cat c where c.kind = 'expense' and c.category_key = case when e.vendor = 'Mileage' and e.kind = 'hauling' then 'mileage' when e.kind = 'board' then 'board_paid' else e.kind end)),
         e.kind, coalesce(s.animal_id, e.animal_id), coalesce(s.amount_cents, e.amount_cents), round(coalesce(s.amount_cents, e.amount_cents) * e.business_pct / 100.0)::bigint
    from horsegpt.expenses e left join horsegpt.expense_splits s on s.expense_id = e.id
   where e.spent_on between p_from and p_to and ((p_barn is null and e.barn_id is null and e.created_by = p_owner) or (p_barn is not null and e.barn_id = p_barn))
  union all
  select 'barnledger_entries', b.id, b.occurred_on, 'in', c.id, 'income', b.horse_uuid, b.amount_cents::bigint, b.amount_cents::bigint
    from horsegpt.barnledger_entries b join horsegpt.barnledger_categories c on c.category_key = b.category_key and c.kind = 'income'
   where b.occurred_on between p_from and p_to and ((p_barn is null and b.barn_uuid is null and b.owner_id = p_owner) or (p_barn is not null and b.barn_uuid = p_barn))
  union all
  select 'invoice_payments', x.id, x.paid_on, 'in', (select c.id from cat c where c.category_key = case x.source_kind when 'board' then 'board' when 'lesson' then 'lesson' else 'rebilled' end), 'income', x.animal_id, x.part, x.part
    from (select p.id, p.paid_on, l.source_kind, l.animal_id,
                 ((round(p.upto * l.upto / l.total) - round(p.upto * l.before / l.total)) - (round(p.before * l.upto / l.total) - round(p.before * l.before / l.total)))::bigint part
            from pays p join lines l on l.invoice_id = p.invoice_id and l.total > 0 where p.paid_on between p_from and p_to) x
   where x.part <> 0;
$$;

-- Somebody who may only look, like an accountant, gets a kept-private cost (money_kept) without its horse here, and without its words in the list below.
create or replace function horsegpt.money_totals(p_owner uuid, p_barn uuid, p_from date, p_to date)
returns table (month date, direction text, category_id uuid, category_key text, category text, tax_line text, animal_id uuid, cents bigint, business_cents bigint, n bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_write boolean := horsegpt.money_can(p_owner, p_barn, true);
begin
  if not horsegpt.money_can(p_owner, p_barn) then raise exception 'HG_NOT_ALLOWED: these books are not shared with you' using errcode = '42501'; end if;
  return query
    select date_trunc('month', x.on_day)::date, x.direction, x.category_id, c.category_key, c.label, c.tax_line,
           case when v_write or x.ref_table <> 'expenses' or not horsegpt.money_kept(x.ref_id) then x.animal_id end, sum(x.cents)::bigint, sum(x.business_cents)::bigint, count(distinct x.ref_id)
      from horsegpt.money_all_lines(p_owner, p_barn, p_from, p_to) x left join horsegpt.barnledger_categories c on c.id = x.category_id
     group by 1, 2, 3, 4, 5, 6, 7 order by 1, 2, 5;
end $$;

-- The list, newest first, with search. An accountant sees the notes but never opens a receipt file.
create or replace function horsegpt.money_lines(p_owner uuid, p_barn uuid, p_from date, p_to date, p_direction text default null, p_category uuid default null, p_animal uuid default null, p_find text default null, p_limit integer default 200, p_skip integer default 0)
returns table (ref_table text, ref_id uuid, on_day date, direction text, category_id uuid, category text, kind text, who text, notes text, cents bigint, business_pct smallint, paid_how text, parts jsonb, receipt_path text, locked boolean, source_table text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_write boolean := horsegpt.money_can(p_owner, p_barn, true); v_find text := '%' || replace(replace(lower(btrim(coalesce(p_find, ''))), '%', ''), '_', '') || '%';
begin
  if not horsegpt.money_can(p_owner, p_barn) then raise exception 'HG_NOT_ALLOWED: these books are not shared with you' using errcode = '42501'; end if;
  return query
    with g as (
      select x.ref_table, x.ref_id, x.on_day, x.direction, min(x.kind) kind, (array_agg(x.category_id))[1] category_id, sum(x.cents)::bigint cents,
             coalesce(jsonb_agg(jsonb_build_object('animal_id', x.animal_id, 'cents', x.cents) order by x.animal_id) filter (where x.animal_id is not null), '[]'::jsonb) parts,
             not v_write and x.ref_table = 'expenses' and horsegpt.money_kept(x.ref_id) hush
        from horsegpt.money_all_lines(p_owner, p_barn, p_from, p_to) x
       where (p_direction is null or x.direction = p_direction) group by 1, 2, 3, 4),
    d as (
      select g.ref_table, g.ref_id, g.on_day, g.direction, g.kind, g.category_id, g.cents, case when g.hush then '[]'::jsonb else g.parts end parts, c.label,
             coalesce(case when not g.hush then e.vendor end, b.payer, (select coalesce(mc.name, horsegpt.display_name(i.client_user_id)) from horsegpt.client_invoices i left join horsegpt.money_clients mc on mc.id = i.client_id where i.id = p.invoice_id)) who,
             coalesce(case when not g.hush then e.notes end, b.memo, p.note) notes, coalesce(e.business_pct, 100::smallint) business_pct, coalesce(e.paid_how, b.paid_how, p.paid_how) paid_how, e.receipt_path,
             coalesce(e.source_table, b.source_table, case when b.source_order_id is not null then 'tradingpost_orders' end) source_table, coalesce(e.created_at, b.created_at, p.created_at) made
        from g left join horsegpt.barnledger_categories c on c.id = g.category_id
        left join horsegpt.expenses e on g.ref_table = 'expenses' and e.id = g.ref_id
        left join horsegpt.barnledger_entries b on g.ref_table = 'barnledger_entries' and b.id = g.ref_id
        left join horsegpt.invoice_payments p on g.ref_table = 'invoice_payments' and p.id = g.ref_id)
    select d.ref_table, d.ref_id, d.on_day, d.direction, d.category_id, d.label, d.kind, d.who, d.notes, d.cents, d.business_pct, d.paid_how, d.parts, case when v_write then d.receipt_path end,
           horsegpt.money_locked(p_owner, p_barn, d.on_day), d.source_table, count(*) over ()
      from d
     where (p_category is null or d.category_id = p_category)
       and (p_animal is null or d.parts @> jsonb_build_array(jsonb_build_object('animal_id', p_animal)))
       and (v_find = '%%' or lower(coalesce(d.who, '') || ' ' || coalesce(d.notes, '') || ' ' || coalesce(d.label, '') || ' ' || to_char(d.cents / 100.0, 'FM9999999990.00')) like v_find)
     order by d.on_day desc, d.made desc, d.ref_id limit least(greatest(p_limit, 1), 1000) offset greatest(p_skip, 0);
end $$;

-- ---------- Paid somewhere else in the app, not in the books yet ----------
create or replace function horsegpt.money_found()
returns table (source_table text, source_id uuid, on_day date, who text, what text, cents bigint, animal_id uuid, category_key text)
language sql stable security definer set search_path = '' as $$
  select f.source_table, f.source_id, f.on_day, f.who, f.what, f.cents, f.animal_id, f.category_key from (
    select 'invoice_payments'::text source_table, p.id source_id, p.paid_on on_day, (select b.name from horsegpt.profiles b where b.id = i.barn_id) who, 'Invoice ' || coalesce(i.number, '') what, p.amount_cents::bigint cents,
           (select case when count(distinct l.animal_id) = 1 then min(l.animal_id::text)::uuid end from horsegpt.invoice_lines l where l.invoice_id = i.id) animal_id, 'board_paid'::text category_key
      from horsegpt.invoice_payments p join horsegpt.client_invoices i on i.id = p.invoice_id where i.client_user_id = (select auth.uid())
    union all
    select 'tradingpost_orders', o.id, o.created_at::date, horsegpt.display_name(o.seller_id), 'Bought in the Marketplace', o.amount_cents, null, 'other' from horsegpt.tradingpost_orders o where o.buyer_id = (select auth.uid()) and o.status in ('paid', 'settled')
    union all
    select 'entries', n.id, coalesce(e.starts_on, n.created_at::date), e.name, coalesce('Entry: ' || c.name, 'Entry'), n.fee_cents, n.animal_id, 'entries'
      from horsegpt.entries n join horsegpt.events e on e.id = n.event_id left join horsegpt.classes c on c.id = n.class_id where n.entrant_id = (select auth.uid()) and n.status in ('paid', 'checked_in') and n.fee_cents > 0
    union all
    select 'learn_purchases', l.id, l.paid_at::date, horsegpt.display_name(l.creator_id), l.item_title, l.amount_cents, null, 'training' from horsegpt.learn_purchases l where l.buyer_id = (select auth.uid()) and l.status = 'paid' and l.test_mode is false
    union all
    select 'event_ticket_orders', t.id, t.paid_at::date, e.name, t.qty || ' x ' || t.ticket_name, t.amount_cents, null, 'travel'
      from horsegpt.event_ticket_orders t join horsegpt.events e on e.id = t.event_id where t.buyer_id = (select auth.uid()) and t.status = 'paid' and not t.test_mode and t.refunded_at is null) f
   where horsegpt.is_member() and f.cents > 0 and f.on_day <= current_date + 1
     and not exists (select 1 from horsegpt.expenses x where x.created_by = (select auth.uid()) and x.source_table = f.source_table and x.source_id = f.source_id)
     and not exists (select 1 from horsegpt.money_skips k where k.created_by = (select auth.uid()) and k.source_table = f.source_table and k.source_id = f.source_id)
   order by f.on_day desc limit 100;
$$;

create or replace function horsegpt.money_found_add(p_table text, p_id uuid, p_category uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare f record; v_id uuid; v_cat uuid;
begin
  select * into f from horsegpt.money_found() x where x.source_table = p_table and x.source_id = p_id;
  if not found then raise exception 'HG_NOT_FOUND: that is already in your books' using errcode = '22023'; end if;
  v_cat := coalesce((select c.id from horsegpt.barnledger_categories c where c.id = p_category and c.kind = 'expense' and (c.owner_id is null or (c.barn_id is null and c.owner_id = (select auth.uid())))),
                    (select c.id from horsegpt.barnledger_categories c where c.category_key = f.category_key and c.owner_id is null));
  insert into horsegpt.expenses (created_by, animal_id, kind, category_id, amount_cents, spent_on, vendor, notes, source_table, source_id)
  values ((select auth.uid()), f.animal_id, coalesce((select c.base_kind from horsegpt.barnledger_categories c where c.id = v_cat), 'other'), v_cat, f.cents, least(f.on_day, current_date), left(f.who, 120), f.what, p_table, p_id) returning id into v_id;
  return v_id;
end $$;

-- Names of the horses in one set of books, for a person who may see the books but not every horse. Bills, budgets, goals and policies only for people who may change them.
create or replace function horsegpt.money_horse_names(p_owner uuid, p_barn uuid)
returns table (animal_id uuid, name text) language sql stable security definer set search_path = '' as $$
  select a.id, coalesce(nullif(btrim(a.barn_name), ''), a.name) from horsegpt.animals a
   where horsegpt.money_can(p_owner, p_barn) and a.id in (
     select coalesce(s.animal_id, e.animal_id) from horsegpt.expenses e left join horsegpt.expense_splits s on s.expense_id = e.id
      where (p_barn is null and e.barn_id is null and e.created_by = p_owner) or (p_barn is not null and e.barn_id = p_barn)
     union select b.horse_uuid from horsegpt.barnledger_entries b
      where (p_barn is null and b.barn_uuid is null and b.owner_id = p_owner) or (p_barn is not null and b.barn_uuid = p_barn)
     union select l.animal_id from horsegpt.invoice_lines l join horsegpt.client_invoices i on i.id = l.invoice_id where p_barn is not null and i.barn_id = p_barn
     union select x.animal_id from (
       select h.animal_id, b.created_by, b.barn_id from horsegpt.money_bill_horses h join horsegpt.money_bills b on b.id = h.bill_id
       union all select g.animal_id, g.created_by, g.barn_id from horsegpt.money_budgets g
       union all select g.animal_id, g.created_by, g.barn_id from horsegpt.money_goals g
       union all select p.horse_uuid, p.owner_id, p.barn_id from horsegpt.stablecover_policies p) x
      where horsegpt.money_can(p_owner, p_barn, true) and ((p_barn is null and x.barn_id is null and x.created_by = p_owner) or (p_barn is not null and x.barn_id = p_barn)));
$$;

revoke all on function horsegpt.money_all_lines(uuid, uuid, date, date), horsegpt.money_totals(uuid, uuid, date, date), horsegpt.money_lines(uuid, uuid, date, date, text, uuid, uuid, text, integer, integer),
  horsegpt.money_found(), horsegpt.money_found_add(text, uuid, uuid), horsegpt.money_horse_names(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.money_totals(uuid, uuid, date, date), horsegpt.money_lines(uuid, uuid, date, date, text, uuid, uuid, text, integer, integer), horsegpt.money_found(), horsegpt.money_found_add(text, uuid, uuid), horsegpt.money_horse_names(uuid, uuid) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('money_skips', 'id', '{id}', 'financial_ledger_entry', 'money_skip', null, null, 'created_by', 'belongs_to', true, true, 'A cost kept out of the books, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger money_skips_node after delete on horsegpt.money_skips for each row execute function core.sync_node_trigger();
