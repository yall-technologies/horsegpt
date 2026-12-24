-- The yearly 1099-NEC file for staff, built from commissions that were really paid. Three functions, no new table, no saved row changed.
-- Additive. Undo: supabase/undo/UNDO_20261224181000_horsegpt_1099_file.sql

-- One line per person at or over the limit in Admin (rule nec_1099_threshold_cents). Refunded commissions come off the total.
-- payee_id is read through json because it only exists once the under-13 payout file is in: then the parent who was paid is on the form.
-- Creator sales are not in here: whether they belong on this form is a question for the accountant.
create or replace function horsegpt.tax_1099_lines(p_year integer)
returns table (user_id uuid, paid_cents bigint, w9_name text, w9_last4 text, form_state text)
language sql stable security definer set search_path = '' as $$
  with zone as (
    select coalesce((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'quota_timezone'), 'UTC') as tz
  ), paid as (
    select coalesce((to_jsonb(e) ->> 'payee_id')::uuid, e.affiliate_id) as who, e.amount_cents::bigint as cents
      from horsegpt.learn_affiliate_earnings e, zone z
     where e.paid_out_at is not null and not e.test_mode and e.currency = 'usd'
       and extract(year from e.paid_out_at at time zone z.tz)::integer = p_year
    union all
    select coalesce((to_jsonb(l) ->> 'payee_id')::uuid, l.recipient_id), l.amount_cents::bigint
      from horsegpt.affiliate_ledger l
     where l.status = 'paid' and l.tax_year = p_year
  ), totals as (
    select p.who, sum(p.cents)::bigint as cents from paid p where p.who is not null group by p.who
  )
  select t.who, t.cents, w9.legal_name, w9.tin_last4,
         case when w9.status = 'on_file' then 'ready'
              when w8.status = 'on_file' then 'foreign'
              when w9.status = 'rejected' or w8.status = 'rejected' then 'rejected'
              else 'missing' end
    from totals t
    left join horsegpt_lockbox.tax_w9 w9 on w9.user_id = t.who
    left join horsegpt_lockbox.tax_w8 w8 on w8.user_id = t.who
   where t.cents >= coalesce(horsegpt.commerce_rule_int('nec_1099_threshold_cents'), 200000)
$$;

-- Counts only, for the admin page.
create or replace function horsegpt.admin_1099_summary(p_year integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return (select jsonb_build_object('people', count(*), 'ready', count(*) filter (where l.form_state = 'ready'),
                 'foreign', count(*) filter (where l.form_state = 'foreign'),
                 'waiting', count(*) filter (where l.form_state in ('missing', 'rejected')),
                 'paid_cents', coalesce(sum(l.paid_cents), 0),
                 'limit_cents', coalesce(horsegpt.commerce_rule_int('nec_1099_threshold_cents'), 200000))
            from horsegpt.tax_1099_lines(p_year) l);
end $$;

-- The lines themselves. Every download is written to the audit log with who took it; names and tax digits stay out of the log.
create or replace function horsegpt.admin_1099_file(p_year integer)
returns table (tax_year integer, member_no bigint, member_name text, legal_name text, tin_last4 text, paid_cents bigint, form_state text)
language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_year is null or p_year not between 2026 and extract(year from now())::integer then raise exception 'HG_BAD_YEAR' using errcode = '22023'; end if;
  perform horsegpt.audit_write('tax_form_download', 'tax_year', p_year::text, null,
    jsonb_build_object('people', (select count(*) from horsegpt.tax_1099_lines(p_year))), 'Tax form file downloaded');
  return query
    select p_year, a.member_no::bigint, btrim(a.first_name || ' ' || a.last_name), l.w9_name, l.w9_last4, l.paid_cents, l.form_state
      from horsegpt.tax_1099_lines(p_year) l
      left join horsegpt.accounts a on a.user_id = l.user_id
     order by l.form_state, l.paid_cents desc;
end $$;

revoke all on function horsegpt.tax_1099_lines(integer), horsegpt.admin_1099_summary(integer), horsegpt.admin_1099_file(integer) from public, anon, authenticated;
grant execute on function horsegpt.admin_1099_summary(integer), horsegpt.admin_1099_file(integer) to authenticated;
