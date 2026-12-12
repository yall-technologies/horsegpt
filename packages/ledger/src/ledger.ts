import type { Attribution, Cents, Compliance, Earner, LedgerLine, Refund, RulesVersion, Sale } from './types.ts';

const DAY_MS = 86_400_000;

function assertCents(n: number, what: string): void {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${what} must be whole cents of 0 or more, got ${n}`);
}

export function validateRules(r: RulesVersion): void {
  if (r.poolDenominator <= 0 || r.poolNumerator < 0 || r.poolNumerator > r.poolDenominator) throw new Error(`Rules ${r.id}: pool share must be between 0 and 1`);
  if (r.levelBps.some((b) => !Number.isInteger(b) || b < 0)) throw new Error(`Rules ${r.id}: level shares must be whole basis points`);
  const total = r.levelBps.reduce((a, b) => a + b, 0);
  if (total > 10_000) throw new Error(`Rules ${r.id}: level shares add up to more than 100% of the pool`);
  if (r.cashLevels < 0 || r.cashLevels > r.levelBps.length) throw new Error(`Rules ${r.id}: cashLevels must be between 0 and the number of levels`);
  if (r.maturationDays < 0) throw new Error(`Rules ${r.id}: maturationDays can't be negative`);
  assertCents(r.minPayoutCents, `Rules ${r.id}: minPayoutCents`);
}

/** Picks the rules that were in force at a moment. Later versions never change earlier sales. */
export function rulesAt(versions: RulesVersion[], at: string): RulesVersion {
  const t = Date.parse(at);
  const pick = [...versions].filter((v) => Date.parse(v.effectiveFrom) <= t).sort((a, b) => Date.parse(b.effectiveFrom) - Date.parse(a.effectiveFrom))[0];
  if (!pick) throw new Error(`No commission rules were in force at ${at}`);
  return pick;
}

/** Who referred whom. Each person gets exactly one referrer, set once. */
export class ReferralTree {
  #byUser = new Map<string, Attribution>();

  attribute(a: Attribution): Attribution {
    if (!a.userId || !a.referrerId) throw new Error('Both people are needed for a referral');
    if (a.userId === a.referrerId) throw new Error('People cannot refer themselves');
    if (this.#byUser.has(a.userId)) throw new Error(`${a.userId} already has a referrer, and that never changes`);
    if (this.upline(a.referrerId, 1000).includes(a.userId)) throw new Error('That referral would make a loop');
    const frozen = Object.freeze({ ...a });
    this.#byUser.set(a.userId, frozen);
    return frozen;
  }

  referrerOf(userId: string): string | undefined {
    return this.#byUser.get(userId)?.referrerId;
  }

  /** Level 1 first: the direct referrer, then their referrer, and so on. */
  upline(userId: string, depth: number): string[] {
    const out: string[] = [];
    let cur = this.referrerOf(userId);
    while (cur && out.length < depth) {
      out.push(cur);
      cur = this.referrerOf(cur);
    }
    return out;
  }

  /** How many people sit at each level under someone. Used by the counts-only view. */
  countsByLevel(userId: string, depth: number): number[] {
    const counts = new Array<number>(depth).fill(0);
    for (const a of this.#byUser.values()) {
      const idx = this.upline(a.userId, depth).indexOf(userId);
      if (idx >= 0) counts[idx]! += 1;
    }
    return counts;
  }

  all(): Attribution[] {
    return [...this.#byUser.values()];
  }
}

/** Append-only. Lines are never edited or deleted; mistakes are fixed with new lines. */
export class Ledger {
  #lines: LedgerLine[] = [];
  #ids = new Set<string>();

  append(line: LedgerLine): LedgerLine {
    if (this.#ids.has(line.id)) throw new Error(`Line ${line.id} is already in the ledger`);
    if (!Number.isSafeInteger(line.amountCents)) throw new Error(`Line ${line.id} must be whole cents`);
    const frozen = Object.freeze({ ...line });
    this.#ids.add(line.id);
    this.#lines.push(frozen);
    return frozen;
  }

  has(id: string): boolean {
    return this.#ids.has(id);
  }

  lines(): readonly LedgerLine[] {
    return this.#lines;
  }
}

export function netOf(sale: Sale): Cents {
  return Math.max(0, sale.grossCents - sale.feesCents - sale.taxCents);
}

export interface SaleResult {
  lines: LedgerLine[];
  skipped: { level: number; earnerId: string; reason: string }[];
  poolCents: Cents;
}

/** Turns one sale into commission lines. Running it twice for the same sale is refused. */
export function recordSale(ledger: Ledger, tree: ReferralTree, versions: RulesVersion[], sale: Sale, earners: Map<string, Earner>): SaleResult {
  assertCents(sale.grossCents, 'gross');
  assertCents(sale.feesCents, 'fees');
  assertCents(sale.taxCents, 'tax');
  const rules = rulesAt(versions, sale.at);
  validateRules(rules);
  const pool = Math.floor((netOf(sale) * rules.poolNumerator) / rules.poolDenominator);
  const upline = tree.upline(sale.buyerId, rules.levelBps.length);
  const lines: LedgerLine[] = [];
  const skipped: SaleResult['skipped'] = [];
  const maturesAt = new Date(Date.parse(sale.at) + rules.maturationDays * DAY_MS).toISOString();

  if (ledger.has(`c:${sale.id}:1`) || ledger.has(`c:${sale.id}:none`)) throw new Error(`Sale ${sale.id} was already recorded`);

  upline.forEach((earnerId, i) => {
    const level = i + 1;
    if (earnerId === sale.buyerId) return skipped.push({ level, earnerId, reason: 'own purchase' });
    const fp = sale.payerFingerprint;
    if (fp && earners.get(earnerId)?.payerFingerprints?.includes(fp)) return skipped.push({ level, earnerId, reason: 'same card or wallet as the earner' });
    const amount = Math.floor((pool * rules.levelBps[i]!) / 10_000);
    if (amount === 0) return skipped.push({ level, earnerId, reason: 'rounds to zero' });
    lines.push(
      ledger.append({
        id: `c:${sale.id}:${level}`,
        kind: 'commission',
        earnerId,
        amountCents: amount,
        saleId: sale.id,
        level,
        rulesVersion: rules.id,
        maturesAt,
        held: level > rules.cashLevels,
        at: sale.at,
      }),
    );
  });
  // Mark the sale as seen even when nobody earned on it, so a replay is still refused.
  if (lines.length === 0) ledger.append({ id: `c:${sale.id}:none`, kind: 'adjustment', earnerId: '_house', amountCents: 0, saleId: sale.id, note: 'no commission due', at: sale.at });
  return { lines, skipped, poolCents: pool };
}

/**
 * Takes commission back in proportion to what was refunded. Works for many partial refunds:
 * after all refunds, the total taken back equals the share refunded, to the cent.
 */
export function recordRefund(ledger: Ledger, sale: Sale, refund: Refund, priorRefunds: Refund[]): LedgerLine[] {
  assertCents(refund.amountCents, 'refund');
  if (refund.saleId !== sale.id) throw new Error('Refund is for a different sale');
  const refundedBefore = priorRefunds.filter((r) => r.saleId === sale.id && r.id !== refund.id).reduce((s, r) => s + r.amountCents, 0);
  const refundedAfter = Math.min(sale.grossCents, refundedBefore + refund.amountCents);
  const out: LedgerLine[] = [];
  for (const line of ledger.lines()) {
    if (line.kind !== 'commission' || line.saleId !== sale.id) continue;
    const targetBack = sale.grossCents === 0 ? line.amountCents : Math.floor((line.amountCents * refundedAfter) / sale.grossCents);
    const alreadyBack = -ledger
      .lines()
      .filter((l) => l.kind === 'reversal' && l.saleId === sale.id && l.level === line.level && l.earnerId === line.earnerId)
      .reduce((s, l) => s + l.amountCents, 0);
    const take = refundedAfter >= sale.grossCents ? line.amountCents - alreadyBack : targetBack - alreadyBack;
    if (take <= 0) continue;
    out.push(
      ledger.append({
        id: `r:${refund.id}:${line.level}`,
        kind: 'reversal',
        earnerId: line.earnerId,
        amountCents: -take,
        saleId: sale.id,
        level: line.level,
        held: line.held,
        note: refund.kind,
        at: refund.at,
      }),
    );
  }
  return out;
}

export interface Balance {
  earnerId: string;
  /** Not yet past the waiting period. */
  pendingCents: Cents;
  /** Past the waiting period and payable once the earner's paperwork is in. Can be negative after a late refund. */
  availableCents: Cents;
  /** Deep levels waiting for counsel to approve paying them. */
  heldCents: Cents;
  paidCents: Cents;
}

export function balances(ledger: Ledger, now: Date): Map<string, Balance> {
  const out = new Map<string, Balance>();
  const get = (id: string) => {
    let b = out.get(id);
    if (!b) out.set(id, (b = { earnerId: id, pendingCents: 0, availableCents: 0, heldCents: 0, paidCents: 0 }));
    return b;
  };
  const maturity = new Map<string, string | undefined>();
  for (const l of ledger.lines()) if (l.kind === 'commission') maturity.set(`${l.saleId}:${l.level}:${l.earnerId}`, l.maturesAt);
  for (const l of ledger.lines()) {
    if (l.earnerId === '_house') continue;
    const b = get(l.earnerId);
    if (l.kind === 'payout') {
      b.availableCents += l.amountCents;
      b.paidCents -= l.amountCents;
      continue;
    }
    if (l.kind === 'adjustment') {
      b.availableCents += l.amountCents;
      continue;
    }
    if (l.held) {
      b.heldCents += l.amountCents;
      continue;
    }
    const m = l.kind === 'commission' ? l.maturesAt : maturity.get(`${l.saleId}:${l.level}:${l.earnerId}`);
    if (m && Date.parse(m) > now.getTime()) b.pendingCents += l.amountCents;
    else b.availableCents += l.amountCents;
  }
  return out;
}

export function complianceReady(c: Compliance): boolean {
  return c.affiliateAgreement && c.compPlan && c.incomeDisclosure;
}

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** USDC has 6 decimal places, so one cent is 10,000 base units. */
export function centsToUsdcUnits(cents: Cents): string {
  assertCents(cents, 'payout');
  return (BigInt(cents) * 10_000n).toString();
}

export interface PayoutItem {
  earnerId: string;
  cents: Cents;
  usdcUnits: string;
  walletAddress: string;
}

export interface PayoutDraft {
  batchId: string;
  items: PayoutItem[];
  blocked: { earnerId: string; cents: Cents; reason: string }[];
  totalCents: Cents;
}

/**
 * Drafts a monthly USDC payout. It does not send money and does not write to the ledger:
 * a person approves the draft, the wallet service sends it, and only then confirmPayout writes the lines.
 */
export function draftPayout(ledger: Ledger, earners: Map<string, Earner>, compliance: Compliance, rules: RulesVersion, batchId: string, now: Date): PayoutDraft {
  const items: PayoutItem[] = [];
  const blocked: PayoutDraft['blocked'] = [];
  for (const b of balances(ledger, now).values()) {
    if (b.availableCents <= 0) {
      if (b.availableCents < 0) blocked.push({ earnerId: b.earnerId, cents: b.availableCents, reason: 'owes back a refunded commission; future earnings cover it first' });
      continue;
    }
    const e = earners.get(b.earnerId);
    let reason: string | undefined;
    if (!complianceReady(compliance)) reason = 'payouts are off until the affiliate agreement, comp plan and income disclosure are approved';
    else if (b.availableCents < rules.minPayoutCents) reason = 'below the minimum payout; rolls to next month';
    else if (!e?.taxFormOnFile) reason = 'no W-9 or W-8 on file';
    else if (!e.walletAddress || !EVM_ADDRESS.test(e.walletAddress)) reason = 'no valid wallet address';
    if (reason) {
      blocked.push({ earnerId: b.earnerId, cents: b.availableCents, reason });
      continue;
    }
    items.push({ earnerId: b.earnerId, cents: b.availableCents, usdcUnits: centsToUsdcUnits(b.availableCents), walletAddress: e!.walletAddress! });
  }
  return { batchId, items, blocked, totalCents: items.reduce((s, i) => s + i.cents, 0) };
}

/** Writes payout lines only for items the wallet service confirms were sent. */
export function confirmPayout(ledger: Ledger, draft: PayoutDraft, sentEarnerIds: string[], at: string): LedgerLine[] {
  const sent = new Set(sentEarnerIds);
  return draft.items
    .filter((i) => sent.has(i.earnerId))
    .map((i) =>
      ledger.append({ id: `p:${draft.batchId}:${i.earnerId}`, kind: 'payout', earnerId: i.earnerId, amountCents: -i.cents, payoutBatchId: draft.batchId, at }),
    );
}

export type EarnerView =
  | { mode: 'counts-only'; referralsByLevel: number[]; note: string }
  | { mode: 'full'; referralsByLevel: number[]; balance: Balance };

/** What an affiliate sees. Until the legal pieces are approved, people see counts, never dollar amounts. */
export function earnerView(earnerId: string, tree: ReferralTree, ledger: Ledger, compliance: Compliance, levels: number, now: Date): EarnerView {
  const referralsByLevel = tree.countsByLevel(earnerId, levels);
  if (!complianceReady(compliance)) {
    return { mode: 'counts-only', referralsByLevel, note: 'Earnings show here once the affiliate program opens.' };
  }
  const balance = balances(ledger, now).get(earnerId) ?? { earnerId, pendingCents: 0, availableCents: 0, heldCents: 0, paidCents: 0 };
  return { mode: 'full', referralsByLevel, balance };
}
