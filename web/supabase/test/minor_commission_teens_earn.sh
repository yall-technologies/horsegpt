#!/usr/bin/env bash
# After 20261217091000: teen and unknown-age inviters earn again; age fields stay. Run on an EMPTY scratch DB.
set -euo pipefail
P="${PSQL:-psql} -v ON_ERROR_STOP=1 -q"
M=web/supabase/migrations
# build stub + 090000 via the block test's setup, minus its final undo
sed '/UNDO_20261217090000/,$d' web/supabase/test/minor_commission_block.sh | sed '/^select dedupe/d' > /tmp/_setup.sh
PSQL="${PSQL:-psql}" bash /tmp/_setup.sh >/dev/null
$P -c "truncate horsegpt.outbound_events"
$P -f $M/20261217091000_horsegpt_minor_commission_teens_earn.sql
$P <<'EOF'
insert into horsegpt.billing_events(kind,account_id,stripe_ref,amount_cents,currency,plan_slug) values
('sale','00000000-0000-0000-0000-000000000002','in_teen2',800,'usd','starter'),
('sale','00000000-0000-0000-0000-000000000003','in_unknown2',800,'usd','starter');
do $$ begin
  assert horsegpt.service_emit_billing_event('paid','svc_teen2','00000000-0000-0000-0000-000000000002',800) is true, 'teen svc should emit';
  assert exists (select 1 from horsegpt.outbound_events where dedupe='sale_paid:in_teen2' and payload->>'inviter_age_group'='13_17'), 'teen sale missing';
  assert exists (select 1 from horsegpt.outbound_events where dedupe='sale_paid:in_unknown2' and payload->>'inviter_age_group'='unknown'), 'unknown sale missing';
  assert (select count(*) from horsegpt.outbound_events where payload->>'schema_version'='3') = 3, 'age fields missing';
end $$;
EOF
$P -f web/supabase/undo/UNDO_20261217091000_horsegpt_minor_commission_teens_earn.sql
$P -c "do \$\$ begin assert horsegpt.service_emit_billing_event('paid','svc_teen3','00000000-0000-0000-0000-000000000002',800) is false, 'undo should re-block'; end \$\$;"
echo "ALL PASS"
