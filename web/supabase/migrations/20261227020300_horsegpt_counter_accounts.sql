-- House accounts: opening one, writing down what was paid, and the monthly statement, which is an invoice in Money so there is one set of books.
-- Nothing here moves money.
-- Undo: supabase/undo/UNDO_20261227020300_horsegpt_counter_accounts.sql

create function horsegpt.store_account_mine(p_account uuid)
returns horsegpt.store_accounts language plpgsql security definer set search_path = '' as $$
declare a horsegpt.store_accounts%rowtype;
begin
  select * into a from horsegpt.store_accounts where id = p_account for update;
  if a.id is null then raise exception 'HG_NOT_FOUND: account' using errcode = '22023'; end if;
  perform horsegpt.store_must(a.shop_id);
  return a;
end $$;

-- One rule for everything that changes what an account owes: a store tied to a page that keeps books needs the money right there. Asked before anything else.
create function horsegpt.store_money_must(p_shop uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare v_page uuid := (select p.id from horsegpt.shops s join horsegpt.profiles p on p.id = s.profile_id where s.id = p_shop and p.kind in ('farm', 'business'));
begin
  if v_page is not null and not horsegpt.barn_can(v_page, 'money') then raise exception 'HG_NOT_ALLOWED: house account money needs money access to the business page' using errcode = '42501'; end if;
end $$;

create function horsegpt.store_account_save(p_shop uuid, p_account uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_account; v_member uuid := nullif(p ->> 'member_id', '')::uuid; v_limit numeric := horsegpt.market_num(p ->> 'limit_cents'); v_terms numeric := horsegpt.market_num(p ->> 'terms_days'); v_max integer := horsegpt.setting_int('store_accounts_max', 2000); v_was horsegpt.store_accounts%rowtype; v_used boolean := false;
begin
  perform horsegpt.store_must(p_shop);
  if not horsegpt.flag_on('store_house_accounts') then raise exception 'HG_OFF: house accounts' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p ->> 'name', ''))) not between 2 and 120 then raise exception 'HG_BAD_NAME: name the account' using errcode = '22023'; end if;
  if v_limit not between 0 and 10000000000 or v_terms not between 0 and 120 or v_terms % 1 <> 0 then raise exception 'HG_BAD_NUMBER: check the limit and the days to pay' using errcode = '22023'; end if;
  if v_id is not null then
    v_was := horsegpt.store_account_mine(v_id);
    if v_was.shop_id <> p_shop then raise exception 'HG_NOT_FOUND: account' using errcode = '22023'; end if;
    v_used := exists (select 1 from horsegpt.store_entries e where e.account_id = v_id) or exists (select 1 from horsegpt.store_specials x where x.account_id = v_id);
    -- the next person would read everything the last one bought. Taking them off and putting them back is fine
    if v_used and v_member is not null and v_member <> coalesce(v_was.member_id, v_was.tied_to) then raise exception 'HG_ANSWERED: this account has somebody else''s charges, open a new one' using errcode = '22023'; end if;
  end if;
  -- a member is only tied to an account at a store they picked themselves
  if v_member is not null and v_member is distinct from v_was.member_id then
    if horsegpt.is_minor_account(v_member) then raise exception 'HG_ADULTS_ONLY: a house account needs an adult' using errcode = '42501'; end if;
    if not exists (select 1 from horsegpt.store_members m where m.shop_id = p_shop and m.user_id = v_member) then raise exception 'HG_NOT_MEMBER: they have to pick your store first' using errcode = '22023'; end if;
    if exists (select 1 from horsegpt.store_accounts a where a.shop_id = p_shop and a.member_id = v_member and a.id is distinct from v_id) then raise exception 'HG_ANSWERED: they already have an account here' using errcode = '22023'; end if;
  end if;
  if v_id is null then
    if (select count(*) from horsegpt.store_accounts a where a.shop_id = p_shop and a.closed_at is null) >= v_max then raise exception 'HG_RATE_LIMIT: % house accounts in a store', v_max using errcode = '54000'; end if;
    insert into horsegpt.store_accounts (shop_id, name) values (p_shop, btrim(p ->> 'name')) returning id into v_id;
  end if;
  update horsegpt.store_accounts a set name = btrim(p ->> 'name'), member_id = v_member, tied_to = coalesce(v_member, case when v_used then coalesce(a.member_id, a.tied_to) end), email = nullif(left(btrim(coalesce(p ->> 'email', '')), 200), ''), phone = nullif(left(btrim(coalesce(p ->> 'phone', '')), 40), ''), address = nullif(left(btrim(coalesce(p ->> 'address', '')), 300), ''),
    limit_cents = v_limit::bigint, terms_days = v_terms::int, exempt_reason = nullif(left(btrim(coalesce(p ->> 'exempt_reason', '')), 120), ''), exempt_form = nullif(left(btrim(coalesce(p ->> 'exempt_form', '')), 120), ''), exempt_until = nullif(p ->> 'exempt_until', '')::date,
    note = nullif(left(btrim(coalesce(p ->> 'note', '')), 1000), ''), closed_at = case when coalesce((p ->> 'closed')::boolean, false) then coalesce(a.closed_at, now()) end where a.id = v_id;
  update horsegpt.money_clients c set name = a.name, email = a.email, phone = a.phone, address = a.address from horsegpt.store_accounts a where a.id = v_id and c.id = a.client_id;
  perform horsegpt.audit_write('store.account', 'store_account', v_id::text, null, jsonb_build_object('limit_cents', v_limit, 'exempt', p ->> 'exempt_reason', 'closed', p ->> 'closed'), null);
  if v_member is not null and v_member is distinct from v_was.member_id then perform horsegpt.notify(v_member, 'messages', 'store_account', 'You have a house account at ' || s.name, 'Charge an order to it and pay the statement later.', '/my-store', (select auth.uid()), 'store_account', v_id) from horsegpt.shops s where s.id = p_shop; end if;
  return v_id;
end $$;

-- Money and credit not used yet goes on the oldest open statement first. Two made on one day go by their oldest charge.
-- A payment is a payment on the invoice. A credit is a line that takes off what is owed, so Money never counts it as income. One used on two statements becomes two
-- credits, each tied to its own, so a statement cancelled in Money gives its credit back.
create function horsegpt.store_apply(p_account uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e record; i record; v_id uuid; v_left bigint; v_amt bigint;
begin
  for e in select x.* from horsegpt.store_entries x left join horsegpt.client_invoices c on c.id = x.invoice_id where x.account_id = p_account and not x.voided
      and ((x.kind = 'payment' and x.used_cents < x.cents) or (x.kind = 'credit' and (c.id is null or c.status = 'void'))) order by x.created_at, x.id for update of x loop
    v_id := e.id;
    v_left := e.cents - case when e.kind = 'payment' then e.used_cents else 0 end;
    for i in select c.id, horsegpt.invoice_balance(c.id) owed from horsegpt.client_invoices c where c.status in ('sent', 'overdue') and c.id in (select x.invoice_id from horsegpt.store_entries x where x.account_id = p_account) order by c.due_on, c.issued_on, (select min(x.created_at) from horsegpt.store_entries x where x.invoice_id = c.id and x.kind = 'charge'), c.id loop
      exit when v_left < 1;
      v_amt := least(v_left, i.owed, 100000000);
      if v_amt < 1 then continue; end if;
      v_left := v_left - v_amt;
      if e.kind = 'payment' then perform horsegpt.invoice_pay_add(i.id, v_amt, current_date, coalesce(e.paid_how, 'other'), e.what); continue; end if;
      insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values (i.id, left('Credit: ' || e.what, 200), -v_amt);
      update horsegpt.store_entries set cents = v_amt, invoice_id = i.id where id = v_id;
      if v_amt = i.owed then perform horsegpt.invoice_mark_paid(i.id, current_date); end if;
      if v_left > 0 then
        insert into horsegpt.store_entries (account_id, kind, cents, order_id, what, on_day, created_by, created_at) values (p_account, 'credit', v_left, e.order_id, e.what, e.on_day, e.created_by, e.created_at) returning id into v_id;
      end if;
    end loop;
    if e.kind = 'payment' then update horsegpt.store_entries set used_cents = cents - v_left where id = e.id and used_cents <> cents - v_left; end if;
  end loop;
end $$;

-- A payment, or a credit the store gives. More than is owed is kept and used on the next statement.
create function horsegpt.store_account_pay(p_account uuid, p_kind text, p_cents bigint, p_how text, p_what text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare a horsegpt.store_accounts%rowtype := horsegpt.store_account_mine(p_account);
begin
  perform horsegpt.store_money_must(a.shop_id);
  if p_kind is null or p_kind not in ('payment', 'credit') or (p_kind = 'payment' and (p_how is null or p_how not in ('cash', 'check', 'card', 'other'))) then raise exception 'HG_BAD_KIND: how they paid' using errcode = '22023'; end if;
  if p_cents is null or p_cents not between 1 and 10000000000 then raise exception 'HG_BAD_NUMBER: how much?' using errcode = '22023'; end if;
  insert into horsegpt.store_entries (account_id, kind, cents, paid_how, what, created_by)
  values (a.id, p_kind, p_cents, case when p_kind = 'payment' then p_how end, coalesce(nullif(left(btrim(coalesce(p_what, '')), 200), ''), case when p_kind = 'payment' then 'Payment' else 'Credit' end), (select auth.uid()));
  perform horsegpt.store_apply(a.id);
  perform horsegpt.audit_write('store.account_' || p_kind, 'store_account', a.id::text, null, jsonb_build_object('cents', p_cents), null);
  if a.member_id is not null then perform horsegpt.notify(a.member_id, 'messages', 'store_paid', s.name || ' wrote down ' || case when p_kind = 'payment' then 'your payment' else 'a credit' end || ': $' || to_char(p_cents / 100.0, 'FM999,999,990.00'), null, '/my-store', (select auth.uid()), 'store_account', a.id) from horsegpt.shops s where s.id = a.shop_id; end if;
  return horsegpt.store_owed(a.id);
end $$;

-- Takes back a payment or credit written down by mistake, while none of it has been used on a statement. After that it is taken off the statement in Money.
create function horsegpt.store_entry_undo(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e horsegpt.store_entries%rowtype; a horsegpt.store_accounts%rowtype;
begin
  select * into e from horsegpt.store_entries where id = p_entry;
  if e.id is null then raise exception 'HG_NOT_FOUND: entry' using errcode = '22023'; end if;
  a := horsegpt.store_account_mine(e.account_id);
  perform horsegpt.store_money_must(a.shop_id);
  if e.kind = 'charge' or e.voided or e.used_cents > 0 or e.order_id is not null or exists (select 1 from horsegpt.client_invoices i where i.id = e.invoice_id and i.status <> 'void') then raise exception 'HG_BAD_STEP: this is already on a statement' using errcode = '22023'; end if;
  update horsegpt.store_entries set voided = true where id = e.id;
end $$;

-- Puts every charge not billed yet on one invoice in Money, sends it, and uses up any money already paid.
create function horsegpt.store_statement_make(p_account uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a horsegpt.store_accounts%rowtype := horsegpt.store_account_mine(p_account); s horsegpt.shops%rowtype; v_client uuid; v_inv uuid; v_lines jsonb; v_ids uuid[]; v_terms integer; i horsegpt.client_invoices%rowtype;
begin
  perform horsegpt.store_money_must(a.shop_id);
  select * into s from horsegpt.shops where id = a.shop_id;
  if not exists (select 1 from horsegpt.profiles p where p.id = s.profile_id and p.kind in ('farm', 'business')) then raise exception 'HG_NO_PAGE: tie the shop to a business page first, so statements have books to go in' using errcode = '22023'; end if;
  select array_agg(e.id), jsonb_agg(jsonb_build_object('description', to_char(e.on_day, 'Mon FMDD') || ', ' || lower(left(e.what, 1)) || substr(e.what, 2) || coalesce(': ' || left((select string_agg(l.qty || ' x ' || l.title, ', ') from horsegpt.shop_order_lines l where l.order_id = e.order_id), 120), ''), 'qty', 1, 'unit_cents', e.cents) order by e.on_day, e.created_at)
    into v_ids, v_lines from (select x.* from horsegpt.store_entries x left join horsegpt.client_invoices c on c.id = x.invoice_id where x.account_id = a.id and x.kind = 'charge' and not x.voided and (c.id is null or c.status = 'void') order by x.on_day, x.created_at limit 500) e;
  if v_ids is null then raise exception 'HG_EMPTY: nothing new to bill' using errcode = '22023'; end if;
  select c.id into v_client from horsegpt.money_clients c where c.id = a.client_id and c.barn_id = s.profile_id;
  if v_client is null then
    insert into horsegpt.money_clients (barn_id, created_by, name, email, phone, address) values (s.profile_id, (select auth.uid()), a.name, a.email, a.phone, a.address) returning id into v_client;
    update horsegpt.store_accounts set client_id = v_client where id = a.id;
  end if;
  v_terms := coalesce(a.terms_days, (select t.terms_days from horsegpt.store_setup t where t.shop_id = s.id), horsegpt.setting_int('store_terms_days', 30));
  v_inv := horsegpt.invoice_save(null, jsonb_build_object('barn_id', s.profile_id, 'client_id', v_client, 'due_on', current_date + v_terms, 'notes', 'House account at ' || s.name, 'lines', v_lines));
  perform horsegpt.invoice_send(v_inv, current_date + v_terms);
  update horsegpt.store_entries set invoice_id = v_inv where id = any (v_ids);
  update horsegpt.store_accounts set statement_on = current_date where id = a.id;
  perform horsegpt.store_apply(a.id);
  select * into i from horsegpt.client_invoices where id = v_inv;
  if a.member_id is not null then perform horsegpt.notify(a.member_id, 'messages', 'store_statement', 'Your statement from ' || s.name || ': $' || to_char(greatest(horsegpt.invoice_balance(v_inv), 0) / 100.0, 'FM999,999,990.00'), 'Due ' || to_char(i.due_on, 'FMMonth FMDD'), '/my-store', (select auth.uid()), 'store_account', a.id); end if;
  return v_inv;
end $$;

-- ---------- Reading ----------
create function horsegpt.store_accounts_list(p_shop uuid)
returns table (id uuid, name text, member text, phone text, owed_cents bigint, not_billed_cents bigint, limit_cents bigint, late boolean, over boolean, exempt boolean, closed boolean) language sql stable security definer set search_path = '' as $$
  select a.id, a.name, case when a.member_id is not null then horsegpt.safe_name(a.member_id) end, a.phone, w.owed,
         coalesce((select sum(e.cents) from horsegpt.store_entries e left join horsegpt.client_invoices i on i.id = e.invoice_id where e.account_id = a.id and e.kind = 'charge' and not e.voided and (i.id is null or i.status = 'void')), 0)::bigint, a.limit_cents,
         exists (select 1 from horsegpt.client_invoices i where i.status in ('sent', 'overdue') and i.due_on < current_date and w.owed > 0 and i.id in (select e.invoice_id from horsegpt.store_entries e where e.account_id = a.id)),
         a.limit_cents is not null and w.owed > a.limit_cents, horsegpt.store_exempt(a.id) is not null, a.closed_at is not null
    from horsegpt.store_accounts a cross join lateral (select horsegpt.store_owed(a.id) owed) w where a.shop_id = p_shop and horsegpt.store_can(p_shop) order by a.closed_at is not null, lower(a.name) limit 5000;
$$;

-- One account's statements. The store and the member it belongs to read the same thing.
create function horsegpt.store_statements(p_account uuid)
returns table (id uuid, number text, status text, issued_on date, due_on date, total_cents bigint, owed_cents bigint, lines jsonb) language sql stable security definer set search_path = '' as $$
  select i.id, i.number, i.status, i.issued_on, i.due_on, t.total, case when i.status in ('sent', 'overdue') then horsegpt.invoice_balance(i.id) else 0 end, t.lines
    from horsegpt.client_invoices i cross join lateral (select coalesce(sum(l.amount_cents), 0)::bigint total, coalesce(jsonb_agg(jsonb_build_object('what', l.description, 'cents', l.amount_cents) order by l.created_at), '[]'::jsonb) lines from horsegpt.invoice_lines l where l.invoice_id = i.id) t
   where i.status <> 'draft' and i.id in (select e.invoice_id from horsegpt.store_entries e where e.account_id = p_account)
     and exists (select 1 from horsegpt.store_accounts a where a.id = p_account and horsegpt.is_member() and horsegpt.flag_on('app_countertop') and (a.member_id = (select auth.uid()) or horsegpt.shop_is_mine(a.shop_id))) order by i.issued_on desc, i.created_at desc limit 60;
$$;

create function horsegpt.store_account_lines(p_account uuid)
returns table (id uuid, kind text, cents bigint, used_cents bigint, what text, on_day date, paid_how text, over_limit boolean, voided boolean, billed boolean, items text) language sql stable security definer set search_path = '' as $$
  select e.id, e.kind, e.cents, case when e.kind = 'credit' and i.status <> 'void' then e.cents else e.used_cents end, e.what, e.on_day, e.paid_how, e.over_limit, e.voided, coalesce(i.status <> 'void', false), (select string_agg(l.qty || ' x ' || l.title, ', ') from horsegpt.shop_order_lines l where l.order_id = e.order_id)
    from horsegpt.store_entries e left join horsegpt.client_invoices i on i.id = e.invoice_id
   where e.account_id = p_account and exists (select 1 from horsegpt.store_accounts a where a.id = p_account and horsegpt.is_member() and horsegpt.flag_on('app_countertop') and (a.member_id = (select auth.uid()) or horsegpt.shop_is_mine(a.shop_id))) order by e.on_day desc, e.created_at desc limit 200;
$$;

-- What the store took in a stretch of days: paid sales, sales put on accounts, tax taken and sales without tax with the reason.
create function horsegpt.store_numbers(p_shop uuid, p_from date, p_to date)
returns table (sales integer, taken_cents bigint, account_cents bigint, tax_cents bigint, taxfree_cents bigint, owed_cents bigint, reasons jsonb) language sql stable security definer set search_path = '' as $$
  with o as (select * from horsegpt.shop_orders x where x.shop_id = p_shop and horsegpt.store_can(p_shop) and x.status not in ('cancelled', 'waiting_parent') and x.sold_at >= p_from and x.sold_at < p_to + 1 and p_to - p_from between 0 and 3660)
  select count(*)::int, (coalesce(sum(o.total_cents) filter (where o.paid), 0) + coalesce(sum(o.deposit_cents) filter (where not o.paid), 0))::bigint, coalesce(sum(o.total_cents - o.deposit_cents) filter (where o.account_id is not null), 0)::bigint, coalesce(sum(o.tax_cents), 0)::bigint, coalesce(sum(o.items_cents - o.off_cents) filter (where o.exempt_reason is not null), 0)::bigint,
         coalesce((select sum(horsegpt.store_owed(a.id)) from horsegpt.store_accounts a where a.shop_id = p_shop and horsegpt.store_can(p_shop)), 0)::bigint,
         (select coalesce(jsonb_agg(r), '[]'::jsonb) from (select x.exempt_reason reason, sum(x.items_cents - x.off_cents)::bigint cents from o x where x.exempt_reason is not null group by 1 order by 2 desc) r) from o;
$$;

revoke all on function horsegpt.store_account_mine(uuid), horsegpt.store_money_must(uuid), horsegpt.store_account_save(uuid, uuid, p jsonb), horsegpt.store_apply(uuid), horsegpt.store_account_pay(uuid, text, bigint, text, text), horsegpt.store_entry_undo(uuid), horsegpt.store_statement_make(uuid), horsegpt.store_accounts_list(uuid), horsegpt.store_statements(uuid), horsegpt.store_account_lines(uuid), horsegpt.store_numbers(uuid, date, date) from public, anon, authenticated;
grant execute on function horsegpt.store_account_save(uuid, uuid, p jsonb), horsegpt.store_account_pay(uuid, text, bigint, text, text), horsegpt.store_entry_undo(uuid), horsegpt.store_statement_make(uuid), horsegpt.store_accounts_list(uuid), horsegpt.store_statements(uuid), horsegpt.store_account_lines(uuid), horsegpt.store_numbers(uuid, date, date) to authenticated;
