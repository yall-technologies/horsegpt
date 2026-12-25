-- Money records are kept at least seven years and their amounts can't be changed, and staff can download a year for the accountant.
-- One new Admin setting, one guard on the money tables, one read-only function. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224199300_horsegpt_money_records.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('money_records_keep_years', '7'::jsonb, false, true, 'How long paid orders, earnings, payouts and refunds must stay before anything can remove them. Never less than 7.', 'integer', 7, 100, null, false, 'Keep money records for', 'Money', 'years')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key = 'money_records_keep_years'
on conflict (key) do nothing;

create or replace function horsegpt.money_keep_years()
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(coalesce((select (s.value #>> '{}')::integer from horsegpt.system_settings s where s.key = 'money_records_keep_years'), 7), 7);
$$;
revoke all on function horsegpt.money_keep_years() from public, anon, authenticated;

-- The first word names the column that says when the money moved; an order nobody paid is not a money record yet.
-- The rest are the columns that can't change after that. Practice rows (test_mode) are not money.
create or replace function horsegpt.keep_money_record()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_new jsonb; v_moved timestamptz; v_column text;
begin
  if tg_op = 'TRUNCATE' then
    raise exception 'HG_MONEY_KEPT: money records can''t be emptied' using errcode = '22023';
  end if;
  v_old := to_jsonb(old);
  v_moved := (v_old ->> tg_argv[0])::timestamptz;
  if v_moved is null or coalesce((v_old ->> 'test_mode')::boolean, false) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    if v_moved > now() - make_interval(years => horsegpt.money_keep_years()) then
      raise exception 'HG_MONEY_KEPT: money records are kept for % years', horsegpt.money_keep_years() using errcode = '22023';
    end if;
    return old;
  end if;
  v_new := to_jsonb(new);
  foreach v_column in array tg_argv[1:] loop
    if v_new -> v_column is distinct from v_old -> v_column then
      raise exception 'HG_MONEY_KEPT: % can''t change once the money has moved', v_column using errcode = '22023';
    end if;
  end loop;
  return new;
end $$;
revoke all on function horsegpt.keep_money_record() from public, anon, authenticated;

create trigger affiliate_ledger_keep before update or delete on horsegpt.affiliate_ledger
  for each row execute function horsegpt.keep_money_record('created_at', 'amount_cents', 'recipient_id', 'tx_id', 'created_at');
create trigger creator_earnings_keep before update or delete on horsegpt.creator_earnings
  for each row execute function horsegpt.keep_money_record('created_at', 'gross_cents', 'platform_fee_cents', 'net_cents', 'currency', 'creator_id', 'created_at');
create trigger learn_affiliate_earnings_keep before update or delete on horsegpt.learn_affiliate_earnings
  for each row execute function horsegpt.keep_money_record('created_at', 'amount_cents', 'currency', 'affiliate_id', 'earning_id', 'created_at');
create trigger refunds_keep before update or delete on horsegpt.refunds
  for each row execute function horsegpt.keep_money_record('created_at', 'amount_cents', 'currency', 'created_at');
create trigger invoices_keep before update or delete on horsegpt.invoices
  for each row execute function horsegpt.keep_money_record('paid_at', 'gross_cents', 'net_cents', 'tax_cents', 'currency', 'paid_at');
create trigger learn_purchases_keep before update or delete on horsegpt.learn_purchases
  for each row execute function horsegpt.keep_money_record('paid_at', 'amount_cents', 'currency', 'paid_at');
create trigger event_ticket_orders_keep before update or delete on horsegpt.event_ticket_orders
  for each row execute function horsegpt.keep_money_record('paid_at', 'amount_cents', 'currency', 'paid_at');
create trigger fundraiser_donations_keep before update or delete on horsegpt.fundraiser_donations
  for each row execute function horsegpt.keep_money_record('paid_at', 'amount_cents', 'paid_at');
create trigger listing_feature_orders_keep before update or delete on horsegpt.listing_feature_orders
  for each row execute function horsegpt.keep_money_record('paid_at', 'amount_cents', 'paid_at');

create trigger ledger_entries_no_truncate before truncate on horsegpt.ledger_entries for each statement execute function horsegpt.keep_money_record('created_at');
create trigger affiliate_ledger_no_truncate before truncate on horsegpt.affiliate_ledger for each statement execute function horsegpt.keep_money_record('created_at');
create trigger creator_earnings_no_truncate before truncate on horsegpt.creator_earnings for each statement execute function horsegpt.keep_money_record('created_at');
create trigger learn_affiliate_earnings_no_truncate before truncate on horsegpt.learn_affiliate_earnings for each statement execute function horsegpt.keep_money_record('created_at');
create trigger refunds_no_truncate before truncate on horsegpt.refunds for each statement execute function horsegpt.keep_money_record('created_at');
create trigger invoices_no_truncate before truncate on horsegpt.invoices for each statement execute function horsegpt.keep_money_record('paid_at');
create trigger learn_purchases_no_truncate before truncate on horsegpt.learn_purchases for each statement execute function horsegpt.keep_money_record('paid_at');
create trigger event_ticket_orders_no_truncate before truncate on horsegpt.event_ticket_orders for each statement execute function horsegpt.keep_money_record('paid_at');
create trigger fundraiser_donations_no_truncate before truncate on horsegpt.fundraiser_donations for each statement execute function horsegpt.keep_money_record('paid_at');
create trigger listing_feature_orders_no_truncate before truncate on horsegpt.listing_feature_orders for each statement execute function horsegpt.keep_money_record('paid_at');

-- One year of money records, a page at a time, oldest first: ask again with the last line's time and id until none come back.
-- People are member numbers, never names. The first page is written to the audit log.
create or replace function horsegpt.admin_money_records(p_year integer, p_after_at timestamptz default null, p_after_id text default '')
returns table (moved_at timestamptz, record_id text, record text, detail text, member_no bigint, debit_cents bigint, credit_cents bigint,
               amount_cents bigint, currency text, status text, reference text)
language plpgsql security definer set search_path = '' as $$
declare v_zone text := coalesce((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'quota_timezone'), 'UTC');
  v_from timestamptz; v_to timestamptz;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_year is null or p_year not between 2026 and extract(year from now() at time zone v_zone)::integer then
    raise exception 'HG_BAD_YEAR' using errcode = '22023';
  end if;
  v_from := make_timestamp(p_year, 1, 1, 0, 0, 0) at time zone v_zone;
  v_to := make_timestamp(p_year + 1, 1, 1, 0, 0, 0) at time zone v_zone;
  if p_after_at is null then
    perform horsegpt.audit_write('money_records_download', 'tax_year', p_year::text, null, '{}'::jsonb, 'Money records downloaded');
  end if;
  return query
    with every_record as (
      select l.created_at as at, l.id::text as rid, 'Ledger' as kind, l.account_code as what, null::uuid as who, l.debit_cents::bigint as debit,
             l.credit_cents::bigint as credit, null::bigint as amount, 'usd' as cur, l.status as state, l.tx_id::text as ref from horsegpt.ledger_entries l
      union all select a.created_at, a.id::text, 'Commission', 'Level ' || a.tier, a.recipient_id, null, null, a.amount_cents, 'usd', a.status, a.tx_id::text from horsegpt.affiliate_ledger a
      union all select e.created_at, e.id::text, 'Lesson commission', 'Level ' || e.tier || ' ' || e.entry_kind, e.affiliate_id, null, null, e.amount_cents, e.currency,
             case when e.paid_out_at is null then 'owed' else 'paid out' end, e.stripe_ref from horsegpt.learn_affiliate_earnings e where not e.test_mode
      union all select c.created_at, c.id::text, 'Creator earning', c.entry_kind || ': ' || coalesce(c.item_title, c.source_kind), c.creator_id, null, null, c.net_cents, c.currency,
             case when c.paid_out_at is null then 'owed' else 'paid out' end, c.stripe_ref from horsegpt.creator_earnings c where not c.test_mode
      union all select p.paid_at, p.id::text, 'Lesson sale', p.item_title, p.buyer_id, null, null, p.amount_cents, p.currency, p.status, p.stripe_payment_intent from horsegpt.learn_purchases p where not p.test_mode
      union all select t.paid_at, t.id::text, 'Event tickets', t.ticket_name, t.buyer_id, null, null, t.amount_cents, t.currency, t.status, t.payment_intent from horsegpt.event_ticket_orders t where not t.test_mode
      union all select d.paid_at, d.id::text, 'Fundraiser gift', null, d.donor_id, null, null, d.amount_cents, 'usd', d.status, d.stripe_session from horsegpt.fundraiser_donations d
      union all select f.paid_at, f.id::text, 'Featured ad', f.days || ' days', f.buyer_id, null, null, f.amount_cents, 'usd', f.status, f.stripe_session_id from horsegpt.listing_feature_orders f
      union all select i.paid_at, i.id::text, 'Plan payment', 'Before fees', i.account_id, null, null, i.gross_cents, i.currency, i.status, i.stripe_invoice_id from horsegpt.invoices i
      union all select r.created_at, r.id::text, 'Refund', r.kind, r.account_id, null, null, -r.amount_cents, r.currency, r.status, r.stripe_ref from horsegpt.refunds r)
    select x.at, x.rid, x.kind, x.what, m.member_no::bigint, x.debit, x.credit, x.amount, x.cur, x.state, x.ref
      from every_record x left join horsegpt.accounts m on m.user_id = x.who
     where x.at >= v_from and x.at < v_to and (p_after_at is null or (x.at, x.rid) > (p_after_at, p_after_id))
     order by x.at, x.rid limit 1000;
end $$;
revoke all on function horsegpt.admin_money_records(integer, timestamptz, text) from public, anon, authenticated;
grant execute on function horsegpt.admin_money_records(integer, timestamptz, text) to authenticated;
