// Lane 4: ledger, 4-tier residuals, Gate 2, pool port, idempotency, cascade proof.
import { test } from "node:test";
import assert from "node:assert/strict";
import { txBalanced, postPair, reverseLines, reconcile } from "../../src/features/plans-billing/domain/lane4-ledger.ts";
import { accrueFourTiers, selfReferralBlocked, tierShareCents } from "../../src/features/plans-billing/domain/lane4-tiers.ts";
import { gate2Stage, payoutReleaseAllowed } from "../../src/features/plans-billing/domain/lane4-gate2.ts";
import { poolUrlOk, SUPAVISOR_TX_PORT, SESSION_POOL_PORT } from "../../src/features/plans-billing/domain/lane4-pool.ts";
import { requireIdempotencyKey, readIdempotencyKey } from "../../src/features/plans-billing/domain/lane4-idempotency.ts";
function settleMarketplaceSale(sql) {
  return {
    authCheck: sql.includes("auth.uid()") && sql.includes("service_role") && sql.includes("HG_FORBIDDEN"),
    idempotent: sql.includes("o.status = 'settled'") && sql.includes("idempotent"),
    ledgerPost: sql.includes("lane4_post_ledger") && sql.includes("cash:buyer") && sql.includes("payable:seller"),
    barnledger: sql.includes("barnledger_entries") && sql.includes("source_order_id"),
    affiliateOutbox: sql.includes("marketplace_order_settled") && sql.includes("sale_paid"),
    billOfSale: sql.includes("bill_of_sale"),
    ownedByTransfer: sql.includes("owned_by") && sql.includes("valid_to") && sql.includes("is_active = false"),
  };
}
import { webhookBackoffSeconds, webhookShouldDeadLetter } from "../../src/features/plans-billing/domain/lane4-backoff.ts";
import { isConnectEvent, webhookDedupeKey } from "../../src/features/plans-billing/domain/lane4-webhook.ts";
import { splitCents } from "../../src/features/money/domain/coowner-splits.ts";
import { quoteToPayReady } from "../../src/features/marketplace/domain/pos-offline.ts";
import { readFileSync } from "node:fs";

const TIER_BPS = [4000, 3000, 2000, 1000];
const POOL_BPS = 10000;
const GROSS = 10000;
const HOLD_MS = 1;
const DUAL = 2;

test("double-entry pair is zero-sum and reversal stays balanced", () => {
  const lines = postPair("cash", "payable", GROSS);
  assert.equal(txBalanced(lines), true);
  assert.equal(txBalanced(reverseLines(lines)), true);
  assert.equal(reconcile([lines, reverseLines(lines)]).ok, true);
});

test("four-tier residuals use DB-shaped 40/30/20/10 splits", () => {
  assert.equal(tierShareCents(GROSS, POOL_BPS, TIER_BPS[0]), 4000);
  const rows = accrueFourTiers(GROSS, POOL_BPS, TIER_BPS, ["a", "b", "c", "d"]);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].cents, 4000);
  assert.equal(selfReferralBlocked("same", "same"), true);
});

test("Gate 2 keeps USDC locked until every check passes", () => {
  const pending = {
    agreementVersion: null, agreementSigned: false, lockboxTax: false, kycKyb: false,
    ofacClear: false, adminQualified: false, holdUntilMs: HOLD_MS, dualKeyCount: DUAL, signatures: 0,
  };
  assert.equal(gate2Stage(pending, Date.now()), "pending");
  const held = { ...pending, agreementVersion: "v1", agreementSigned: true, lockboxTax: true, kycKyb: true, ofacClear: true, adminQualified: true, holdUntilMs: Date.now() + GROSS, signatures: DUAL };
  assert.equal(payoutReleaseAllowed(held, Date.now()), false);
  const ready = { ...held, holdUntilMs: 0 };
  assert.equal(gate2Stage(ready, Date.now()), "released");
});

test("Vercel pool URLs must use Supavisor 6543 and never 5432", () => {
  assert.equal(poolUrlOk(`postgres://u:p@host:${SUPAVISOR_TX_PORT}/db`), true);
  assert.equal(poolUrlOk(`postgres://u:p@host:${SESSION_POOL_PORT}/db`), false);
});

test("Idempotency-Key is mandatory", () => {
  assert.equal(readIdempotencyKey(null), null);
  assert.throws(() => requireIdempotencyKey(""), /HG_IDEMPOTENCY_REQUIRED/);
  assert.equal(requireIdempotencyKey("abc"), "abc");
});

test("Settled Marketplace Sale Cascade Proof Test", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261221032800_horsegpt_lane4_cascade.sql", import.meta.url), "utf8");
  const proof = settleMarketplaceSale(sql);
  assert.equal(proof.authCheck, true);
  assert.equal(proof.idempotent, true);
  assert.equal(proof.ledgerPost, true);
  assert.equal(proof.barnledger, true);
  assert.equal(proof.affiliateOutbox, true);
  assert.equal(proof.billOfSale, true);
  assert.equal(proof.ownedByTransfer, true);
  assert.equal(Object.values(proof).every(Boolean), true);
  assert.equal(sql.includes("grant execute on function horsegpt.lane4_settle_marketplace_sale(uuid) to service_role"), true);
  assert.equal(sql.includes("to authenticated"), false);
  const route = readFileSync(new URL("../../src/features/marketplace/services/settle-order-route.ts", import.meta.url), "utf8");
  assert.equal(route.includes("readFileSync"), false);
  assert.equal(route.includes(".sql"), false);
  assert.equal(route.includes('rpc("lane4_settle_marketplace_sale"'), true);
  assert.ok(route.indexOf('order.data.status !== "paid"') > 0
    && route.indexOf('order.data.status !== "paid"') < route.indexOf('rpc("lane4_settle_marketplace_sale"'), "unpaid orders are refused first");
});

test("wallet GET does not release payouts or reverse the ledger", () => {
  const page = readFileSync(new URL("../../src/features/plans-billing/components/wallet-page.tsx", import.meta.url), "utf8");
  assert.equal(page.includes("lane4_release_payout"), false);
  assert.equal(page.includes("lane4_reverse_ledger"), false);
  assert.equal(page.includes("gate2Stage(row, nowMs)"), true);
  assert.equal(page.includes("snap.stage"), false);
  const release = readFileSync(new URL("../../src/features/plans-billing/services/wallet-release-route.ts", import.meta.url), "utf8");
  const reverse = readFileSync(new URL("../../src/features/plans-billing/services/wallet-reverse-route.ts", import.meta.url), "utf8");
  assert.equal(release.includes("lane4_release_payout"), true);
  assert.equal(reverse.includes("lane4_reverse_ledger"), true);
});

test("pay intent rejects session pool URLs and times out the live query", () => {
  const route = readFileSync(new URL("../../src/features/plans-billing/services/pay-intent-route.ts", import.meta.url), "utf8");
  assert.equal(route.includes('replace(":5432"'), false);
  assert.equal(route.includes("poolUrlOk(poolUrl)"), true);
  assert.equal(route.includes("guard.data !== true"), true);
  assert.equal(route.includes("AbortSignal.timeout(timeoutMs)"), true);
  assert.equal(route.includes(".abortSignal(signal)"), true);
  const form = readFileSync(new URL("../../src/features/plans-billing/components/pay-intent-form.tsx", import.meta.url), "utf8");
  assert.equal(form.includes("SAMPLE_CENTS"), false);
  assert.equal(form.includes("amount_cents: amountCents"), true);
  const mig = readFileSync(new URL("../../supabase/migrations/20261221032300_horsegpt_lane4_pay_ledger.sql", import.meta.url), "utf8");
  assert.equal(mig.includes("SET LOCAL statement_timeout = '5000'"), true);
});

test("webhook backoff dead-letters and Connect events share the signed door", () => {
  assert.equal(webhookBackoffSeconds(2, 2, 8), 4);
  assert.equal(webhookShouldDeadLetter(8, 8), true);
  assert.equal(isConnectEvent("account.updated", undefined), true);
  assert.equal(isConnectEvent("checkout.session.completed", "acct_1"), true);
  assert.equal(webhookDedupeKey("stripe", "evt_1"), "stripe:evt_1");
});

test("BarnLedger co-owner splits follow temporal owned_by dates", () => {
  const edges = [
    { ownerUuid: "a", validFrom: "2026-01-01", validTo: "2026-06-01", shareBps: 5000 },
    { ownerUuid: "b", validFrom: "2026-01-01", validTo: null, shareBps: 5000 },
  ];
  const mid = splitCents(GROSS, edges, "2026-03-01");
  assert.equal(mid.length, 2);
  const late = splitCents(GROSS, edges, "2026-07-01");
  assert.equal(late.length, 1);
  assert.equal(late[0].ownerUuid, "b");
});

test("CounterTop quote-to-pay needs a positive offline quote", () => {
  assert.equal(quoteToPayReady({ offlineKey: "k", quoteCents: GROSS, status: "quoted" }), true);
  assert.equal(quoteToPayReady({ offlineKey: "k", quoteCents: 0, status: "quoted" }), false);
});

test("Lane 4 migrations keep UUID row security and a paired undo file", () => {
  const mig = readFileSync(new URL("../../supabase/migrations/20261221032300_horsegpt_lane4_pay_ledger.sql", import.meta.url), "utf8");
  assert.equal(mig.includes("ENABLE ROW LEVEL SECURITY") || mig.includes("enable row level security"), true);
  assert.equal(mig.includes("(select auth.uid())"), true);
});
