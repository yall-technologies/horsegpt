-- The books are checked every night and admins are told when something doesn't add up (SAAS-042).
-- Reads the money tables and writes one line a day in a new table. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224220000_horsegpt_books_check.sql
create table horsegpt.books_checks (
  id uuid primary key default gen_random_uuid(),
  checked_on date not null unique,
  checked_at timestamptz not null default now(),
  entries bigint not null,
  problems integer not null,
  detail jsonb not null default '[]'::jsonb
);
comment on table horsegpt.books_checks is 'One line a day: how many money lines were checked and what did not add up. No names.';
alter table horsegpt.books_checks enable row level security;
alter table horsegpt.books_checks force row level security;
create policy books_checks_admin on horsegpt.books_checks for select to authenticated
  using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
revoke all on horsegpt.books_checks from public, anon, authenticated;
grant select on horsegpt.books_checks to authenticated;
grant all on horsegpt.books_checks to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('books_checks', 'id', '{id}', 'document_artifact', 'books_check', null, null, null, 'belongs_to', true, false, 'One nightly check of the money books')
on conflict (home_table) do nothing;
create trigger books_checks_node after insert or delete on horsegpt.books_checks for each row execute function core.sync_node_trigger();

-- Everything that doesn't add up right now. ref is the sale, transfer or money entry; off_by is in cents.
create function horsegpt.books_problems()
returns table (problem text, ref uuid, off_by bigint) language sql stable security definer set search_path = '' as $$
  with tx as (
    select e.tx_id, sum(e.debit_cents)::bigint as debits, sum(e.credit_cents)::bigint as credits
      from horsegpt.ledger_entries e group by e.tx_id),
  undone as (
    select a.target_id, a.after ->> 'reversal' as undo_tx from horsegpt.audit_log a
     where a.target_kind = 'ledger_tx' and a.after ? 'reversal')
  select 'two_sides_differ', t.tx_id, t.debits - t.credits from tx t where t.debits <> t.credits
  union all
  select 'sale_not_booked', o.id, o.amount_cents - coalesce(t.debits, 0)
    from horsegpt.tradingpost_orders o left join tx t on t.tx_id = o.id
   where o.status = 'settled' and coalesce(t.debits, 0) <> o.amount_cents
  union all
  select 'booked_before_settled', o.id, t.debits
    from horsegpt.tradingpost_orders o join tx t on t.tx_id = o.id where o.status in ('open', 'paid')
  union all
  select 'refund_not_booked', o.id, t.debits
    from horsegpt.tradingpost_orders o join tx t on t.tx_id = o.id
   where o.status = 'refunded' and not exists (select 1 from undone u where u.target_id = o.id::text)
  union all
  select 'transfer_not_booked', c.id, c.amount_cents - coalesce(t.debits, 0)
    from horsegpt.cash_transfers c left join tx t on t.tx_id = c.id
   where c.status <> 'failed' and coalesce(t.debits, 0) <> c.amount_cents
  union all
  select 'no_known_reason', t.tx_id, t.debits from tx t
   where not exists (select 1 from horsegpt.tradingpost_orders o where o.id = t.tx_id)
     and not exists (select 1 from horsegpt.cash_transfers c where c.id = t.tx_id)
     and not exists (select 1 from undone u where u.undo_tx = t.tx_id::text)
  union all
  select 'shares_over_sale', o.id, sum(s.amount_cents) - o.amount_cents
    from horsegpt.tradingpost_orders o join horsegpt.affiliate_ledger s on s.tx_id = o.id
   where s.status <> 'reversed' group by o.id, o.amount_cents having sum(s.amount_cents) > o.amount_cents
$$;

-- Run by the nightly job below. One line a day; a second run the same day replaces it and tells nobody twice.
create function horsegpt.run_books_check()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_kept constant integer := 50;  -- lines kept for the screen; the count is always whole
  v_found integer; v_detail jsonb; v_id uuid; r record;
begin
  perform pg_advisory_xact_lock(hashtextextended('books_check', 0));
  select count(*), coalesce(jsonb_agg(to_jsonb(p) - 'n' order by p.n) filter (where p.n <= v_kept), '[]'::jsonb)
    into v_found, v_detail
    from (select q.*, row_number() over (order by abs(q.off_by) desc, q.ref) as n from horsegpt.books_problems() q) p;
  insert into horsegpt.books_checks as b (checked_on, entries, problems, detail)
  values (current_date, (select count(*) from horsegpt.ledger_entries), v_found, v_detail)
  on conflict (checked_on) do update set checked_at = now(), entries = excluded.entries, problems = excluded.problems, detail = excluded.detail
  returning b.id into v_id;
  if v_found > 0 and not exists (select 1 from horsegpt.notifications n where n.kind = 'books_off' and n.ref_id = v_id) then
    for r in select a.user_id from horsegpt.admins a loop
      perform horsegpt.notify(r.user_id, 'safety', 'books_off', format('The money books don''t add up: %s to look at', v_found),
        'The nightly check found money that doesn''t match its records. Tap to see each one.', '/admin#books', null, 'books_check', v_id);
    end loop;
  end if;
  return v_found;
end $$;
revoke all on function horsegpt.books_problems(), horsegpt.run_books_check() from public, anon, authenticated;
grant execute on function horsegpt.books_problems(), horsegpt.run_books_check() to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-books-check', '35 9 * * *', 'select horsegpt.run_books_check()');
  end if;
end $$;
