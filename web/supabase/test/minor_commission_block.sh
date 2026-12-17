#!/usr/bin/env bash
# Local test for 20261217090000_horsegpt_minor_commission_block (stub schema, no Supabase needed).
# Usage: PSQL="psql -h <host> -p <port> -U postgres" bash web/supabase/test/minor_commission_block.sh  (run from repo root, on an EMPTY scratch DB)
set -euo pipefail
P="${PSQL:-psql} -v ON_ERROR_STOP=1 -q"
M=web/supabase/migrations
$P <<'EOF'
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema horsegpt;
create table horsegpt.accounts(user_id uuid primary key, member_no int, age_group text, is_18_plus boolean, adult_on date, invited_by uuid, invite_id uuid);
create table horsegpt.invoices(id uuid primary key, gross_cents int, fee_cents int, tax_cents int, net_cents int, stripe_invoice_id text);
create table horsegpt.system_settings(key text primary key, value jsonb);
create table horsegpt.outbound_events(kind text, dedupe text unique, payload jsonb, occurred timestamptz);
create function horsegpt.emit_event(p_kind text, p_dedupe text, p_payload jsonb, p_occurred timestamptz default now()) returns boolean language sql as $f$ insert into horsegpt.outbound_events values(p_kind,p_dedupe,p_payload,p_occurred) on conflict do nothing returning true $f$;
create table horsegpt.billing_events(kind text, account_id uuid, invoice_id uuid, stripe_ref text, amount_cents int, currency text, plan_slug text, occurred_at timestamptz default now());
EOF
sed -n '/create or replace function horsegpt.affiliate_payload/,/^\$\$;/p' $M/20261216210000_yalls_id_window.sql | $P
sed -n '/^-- 3. Money events/,/^-- 4\./p' $M/20261216210000_yalls_id_window.sql | $P
$P -c "create trigger t after insert on horsegpt.billing_events for each row execute function horsegpt.emit_sale_event();"
$P -f $M/20261217090000_horsegpt_minor_commission_block.sql
$P <<'EOF'
insert into horsegpt.accounts values
('00000000-0000-0000-0000-00000000000a',1,'18_plus',true,null,null,null),
('00000000-0000-0000-0000-00000000000b',2,'13_17',false,'2030-01-01',null,null),
('00000000-0000-0000-0000-00000000000c',3,null,null,null,null,null),
('00000000-0000-0000-0000-00000000000d',4,'13_17',false,'2025-01-01',null,null),
('00000000-0000-0000-0000-000000000001',11,'18_plus',true,null,'00000000-0000-0000-0000-00000000000a',null),
('00000000-0000-0000-0000-000000000002',12,'18_plus',true,null,'00000000-0000-0000-0000-00000000000b',null),
('00000000-0000-0000-0000-000000000003',13,'18_plus',true,null,'00000000-0000-0000-0000-00000000000c',null),
('00000000-0000-0000-0000-000000000004',14,'13_17',false,'2030-01-01','00000000-0000-0000-0000-00000000000d',null);
insert into horsegpt.billing_events(kind,account_id,stripe_ref,amount_cents,currency,plan_slug) values
('sale','00000000-0000-0000-0000-000000000001','in_adult_inviter',800,'usd','starter'),
('sale','00000000-0000-0000-0000-000000000002','in_teen_inviter',800,'usd','starter'),
('sale','00000000-0000-0000-0000-000000000003','in_unknown_age_inviter',800,'usd','starter'),
('sale','00000000-0000-0000-0000-000000000004','in_inviter_now_18',800,'usd','starter'),
('refund','00000000-0000-0000-0000-000000000002','re_teen_inviter',800,'usd','starter');
do $$ begin
  assert horsegpt.service_emit_billing_event('paid','svc_teen','00000000-0000-0000-0000-000000000002',800) is false, 'teen svc event should be blocked';
  assert horsegpt.service_emit_billing_event('paid','svc_adult','00000000-0000-0000-0000-000000000001',800) is true, 'adult svc event should pass';
  assert (select count(*) from horsegpt.outbound_events) = 3, 'expected 3 events (2 adult sales + 1 adult svc)';
  assert not exists (select 1 from horsegpt.outbound_events where payload->>'inviter_age_group' <> '18_plus'), 'minor inviter leaked';
  assert exists (select 1 from horsegpt.outbound_events where dedupe='sale_paid:in_inviter_now_18' and payload->>'age_group'='13_17'), 'age_group missing';
end $$;
select dedupe, payload->>'inviter_age_group' inviter_age, payload->>'age_group' buyer_age, payload->>'schema_version' v from horsegpt.outbound_events order by 1;
EOF
$P -f web/supabase/undo/UNDO_20261217090000_horsegpt_minor_commission_block.sql
$P -c "do \$\$ begin assert horsegpt.service_emit_billing_event('paid','svc_teen_after_undo','00000000-0000-0000-0000-000000000002',800) is true, 'undo should restore old behaviour'; assert not exists (select 1 from pg_proc where proname='member_age_group'), 'helper not dropped'; end \$\$;"
echo "ALL PASS"
