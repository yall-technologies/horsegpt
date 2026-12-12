import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFT_COMPLIANCE,
  DRAFT_RULES,
  Ledger,
  ReferralTree,
  balances,
  centsToUsdcUnits,
  confirmPayout,
  draftPayout,
  earnerView,
  recordRefund,
  recordSale,
  rulesAt,
  validateRules,
} from '../src/index.ts';
import type { Compliance, Earner, Refund, RulesVersion, Sale } from '../src/index.ts';

// TEST DATA ONLY. Made-up people A <- B <- C <- D <- E (A referred B, B referred C, and so on).
function chain(): ReferralTree {
  const t = new ReferralTree();
  const at = '2026-12-01T00:00:00Z';
  t.attribute({ userId: 'B', referrerId: 'A', at });
  t.attribute({ userId: 'C', referrerId: 'B', at });
  t.attribute({ userId: 'D', referrerId: 'C', at });
  t.attribute({ userId: 'E', referrerId: 'D', at });
  return t;
}
const OPEN: Compliance = { affiliateAgreement: true, compPlan: true, incomeDisclosure: true };
const wallet = '0x' + 'ab'.repeat(20);
const earners = new Map<string, Earner>(
  ['A', 'B', 'C', 'D'].map((id) => [id, { id, taxFormOnFile: true, walletAddress: wallet }]),
);
const sale: Sale = { id: 's1', buyerId: 'E', grossCents: 3000, feesCents: 117, taxCents: 183, at: '2026-12-02T00:00:00Z' };

test('referrals are set once and cannot loop or point at yourself', () => {
  const t = chain();
  assert.throws(() => t.attribute({ userId: 'B', referrerId: 'C', at: 'x' }), /never changes/);
  assert.throws(() => t.attribute({ userId: 'Z', referrerId: 'Z', at: 'x' }), /themselves/);
  assert.throws(() => t.attribute({ userId: 'A', referrerId: 'E', at: 'x' }), /loop/);
  assert.deepEqual(t.upline('E', 4), ['D', 'C', 'B', 'A']);
});

test('a $30 sale pays the pool on net, split by level, deep levels held', () => {
  const ledger = new Ledger();
  const r = recordSale(ledger, chain(), [DRAFT_RULES], sale, earners);
  // Net is 3000 - 117 - 183 = 2700 cents. A third is 900.
  assert.equal(r.poolCents, 900);
  assert.deepEqual(r.lines.map((l) => [l.earnerId, l.amountCents, l.held]), [
    ['D', 360, false],
    ['C', 270, true],
    ['B', 180, true],
    ['A', 90, true],
  ]);
  const total = r.lines.reduce((s, l) => s + l.amountCents, 0);
  assert.ok(total <= r.poolCents, 'never pays more than the pool');
});

test('recording the same sale twice is refused', () => {
  const ledger = new Ledger();
  recordSale(ledger, chain(), [DRAFT_RULES], sale, earners);
  assert.throws(() => recordSale(ledger, chain(), [DRAFT_RULES], sale, earners), /already/);
});

test('a sale with no referrer is still marked as seen', () => {
  const ledger = new Ledger();
  const r = recordSale(ledger, new ReferralTree(), [DRAFT_RULES], { ...sale, id: 's-solo', buyerId: 'nobody' }, earners);
  assert.equal(r.lines.length, 0);
  assert.throws(() => recordSale(ledger, new ReferralTree(), [DRAFT_RULES], { ...sale, id: 's-solo', buyerId: 'nobody' }, earners), /already/);
});

test('same card as the earner earns nothing on that level', () => {
  const ledger = new Ledger();
  const withCard = new Map(earners);
  withCard.set('D', { id: 'D', taxFormOnFile: true, walletAddress: wallet, payerFingerprints: ['fp-1'] });
  const r = recordSale(ledger, chain(), [DRAFT_RULES], { ...sale, payerFingerprint: 'fp-1' }, withCard);
  assert.equal(r.lines.find((l) => l.earnerId === 'D'), undefined);
  assert.equal(r.skipped[0]!.reason, 'same card or wallet as the earner');
});

test('commission waits 30 days before it can be paid', () => {
  const ledger = new Ledger();
  recordSale(ledger, chain(), [DRAFT_RULES], sale, earners);
  assert.equal(balances(ledger, new Date('2026-12-15T00:00:00Z')).get('D')!.pendingCents, 360);
  assert.equal(balances(ledger, new Date('2027-01-02T00:00:00Z')).get('D')!.availableCents, 360);
  assert.equal(balances(ledger, new Date('2027-01-02T00:00:00Z')).get('C')!.heldCents, 270);
});

test('partial refunds take back commission in step, and a full refund takes back all of it', () => {
  const ledger = new Ledger();
  recordSale(ledger, chain(), [DRAFT_RULES], sale, earners);
  const r1: Refund = { id: 'rf1', saleId: 's1', amountCents: 1000, kind: 'refund', at: '2026-12-05T00:00:00Z' };
  recordRefund(ledger, sale, r1, []);
  assert.equal(balances(ledger, new Date('2027-02-01T00:00:00Z')).get('D')!.availableCents, 240);
  const r2: Refund = { id: 'rf2', saleId: 's1', amountCents: 2000, kind: 'chargeback', at: '2026-12-06T00:00:00Z' };
  recordRefund(ledger, sale, r2, [r1]);
  const after = balances(ledger, new Date('2027-02-01T00:00:00Z'));
  for (const id of ['A', 'B', 'C', 'D']) {
    const b = after.get(id)!;
    assert.equal(b.availableCents + b.heldCents + b.pendingCents, 0, `${id} should be back to zero`);
  }
});

test('a refund after payout leaves a negative balance that blocks the next payout', () => {
  const ledger = new Ledger();
  recordSale(ledger, chain(), [DRAFT_RULES], sale, earners);
  const rules: RulesVersion = { ...DRAFT_RULES, minPayoutCents: 100 };
  const d = draftPayout(ledger, earners, OPEN, rules, 'b1', new Date('2027-01-05T00:00:00Z'));
  confirmPayout(ledger, d, ['D'], '2027-01-05T00:00:00Z');
  recordRefund(ledger, sale, { id: 'rf', saleId: 's1', amountCents: 3000, kind: 'chargeback', at: '2027-01-10T00:00:00Z' }, []);
  const d2 = draftPayout(ledger, earners, OPEN, rules, 'b2', new Date('2027-02-05T00:00:00Z'));
  assert.equal(d2.items.length, 0);
  assert.equal(d2.blocked.find((b) => b.earnerId === 'D')!.cents, -360);
});

test('payouts stay off until the legal pieces are approved, and need tax form, wallet and the minimum', () => {
  const ledger = new Ledger();
  recordSale(ledger, chain(), [DRAFT_RULES], sale, earners);
  const later = new Date('2027-01-05T00:00:00Z');
  const closed = draftPayout(ledger, earners, DRAFT_COMPLIANCE, DRAFT_RULES, 'b', later);
  assert.equal(closed.items.length, 0);
  assert.match(closed.blocked[0]!.reason, /payouts are off/);

  const low = draftPayout(ledger, earners, OPEN, DRAFT_RULES, 'b', later);
  assert.match(low.blocked[0]!.reason, /minimum/);

  const rules = { ...DRAFT_RULES, minPayoutCents: 100 };
  const noForm = new Map(earners);
  noForm.set('D', { id: 'D', taxFormOnFile: false, walletAddress: wallet });
  assert.match(draftPayout(ledger, noForm, OPEN, rules, 'b', later).blocked[0]!.reason, /W-9/);
  const badWallet = new Map(earners);
  badWallet.set('D', { id: 'D', taxFormOnFile: true, walletAddress: 'not-a-wallet' });
  assert.match(draftPayout(ledger, badWallet, OPEN, rules, 'b', later).blocked[0]!.reason, /wallet/);

  const ok = draftPayout(ledger, earners, OPEN, rules, 'b', later);
  assert.deepEqual(ok.items, [{ earnerId: 'D', cents: 360, usdcUnits: '3600000', walletAddress: wallet }]);
});

test('only confirmed sends become payout lines, and a batch cannot be paid twice', () => {
  const ledger = new Ledger();
  recordSale(ledger, chain(), [DRAFT_RULES], sale, earners);
  const rules = { ...DRAFT_RULES, minPayoutCents: 100 };
  const d = draftPayout(ledger, earners, OPEN, rules, 'b1', new Date('2027-01-05T00:00:00Z'));
  assert.equal(confirmPayout(ledger, d, [], '2027-01-05T00:00:00Z').length, 0);
  confirmPayout(ledger, d, ['D'], '2027-01-05T00:00:00Z');
  assert.throws(() => confirmPayout(ledger, d, ['D'], '2027-01-05T00:00:00Z'), /already/);
  assert.equal(balances(ledger, new Date('2027-01-06T00:00:00Z')).get('D')!.paidCents, 360);
});

test('people see referral counts but no dollars until the program opens', () => {
  const ledger = new Ledger();
  const t = chain();
  recordSale(ledger, t, [DRAFT_RULES], sale, earners);
  const v = earnerView('A', t, ledger, DRAFT_COMPLIANCE, 4, new Date());
  assert.equal(v.mode, 'counts-only');
  assert.deepEqual(v.referralsByLevel, [1, 1, 1, 1]);
  assert.equal('balance' in v, false);
  assert.equal(earnerView('A', t, ledger, OPEN, 4, new Date()).mode, 'full');
});

test('old sales keep the rules that were in force then', () => {
  const v2: RulesVersion = { ...DRAFT_RULES, id: 'v2', effectiveFrom: '2027-01-01T00:00:00Z', levelBps: [5000] };
  assert.equal(rulesAt([DRAFT_RULES, v2], '2026-12-31T00:00:00Z').id, DRAFT_RULES.id);
  assert.equal(rulesAt([DRAFT_RULES, v2], '2027-01-02T00:00:00Z').id, 'v2');
  assert.throws(() => validateRules({ ...DRAFT_RULES, levelBps: [6000, 5000] }), /more than 100%/);
});

test('USDC amounts use 6 decimals with no rounding', () => {
  assert.equal(centsToUsdcUnits(1), '10000');
  assert.equal(centsToUsdcUnits(123456789), '1234567890000');
  assert.throws(() => centsToUsdcUnits(1.5));
});

test('the ledger never lets a line be changed', () => {
  const ledger = new Ledger();
  const line = ledger.append({ id: 'x', kind: 'adjustment', earnerId: 'A', amountCents: 5, at: '2026-12-01T00:00:00Z' });
  assert.throws(() => {
    (line as { amountCents: number }).amountCents = 999;
  });
});
