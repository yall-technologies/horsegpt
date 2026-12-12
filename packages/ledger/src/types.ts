/** All money is whole US cents. Never floats. */
export type Cents = number;

export interface Attribution {
  /** The person who signed up. */
  userId: string;
  /** The person whose link or code brought them in. Set once, never changed. */
  referrerId: string;
  at: string;
}

/**
 * A version of the commission rules. Old sales keep the rules that were in force when they happened.
 * Every number here is Kinnon's decision (with the lawyer). Defaults in rules.ts are a DRAFT, not approved.
 */
export interface RulesVersion {
  id: string;
  /** ISO time this version starts applying. */
  effectiveFrom: string;
  /** Share of net revenue that goes into the commission pool, as a fraction (1/3 = numerator 1, denominator 3). */
  poolNumerator: number;
  poolDenominator: number;
  /** Each upline level's share of the pool in basis points (10000 = 100%). Level 1 is the direct referrer. */
  levelBps: number[];
  /** Days after a sale before its commission can be paid, so refunds and chargebacks can land first. */
  maturationDays: number;
  /** Levels 1..cashLevels are paid out. Deeper levels are recorded but held until counsel approves paying them. */
  cashLevels: number;
  /** Smallest payout we send, so network fees never eat a payout. */
  minPayoutCents: Cents;
}

export interface Sale {
  id: string;
  buyerId: string;
  grossCents: Cents;
  /** Payment processor and network fees. */
  feesCents: Cents;
  taxCents: Cents;
  at: string;
  /** A one-way fingerprint of the card or wallet used (never the number itself). Used to block self-dealing. */
  payerFingerprint?: string;
}

export interface Refund {
  id: string;
  saleId: string;
  /** Amount returned to the buyer, out of the sale's gross. A chargeback is a refund with kind 'chargeback'. */
  amountCents: Cents;
  kind: 'refund' | 'chargeback';
  at: string;
}

export type LineKind = 'commission' | 'reversal' | 'payout' | 'adjustment';

export interface LedgerLine {
  id: string;
  kind: LineKind;
  earnerId: string;
  /** Positive adds to what we owe the earner; negative takes away. */
  amountCents: Cents;
  saleId?: string;
  level?: number;
  rulesVersion?: string;
  /** When this commission can first be paid. */
  maturesAt?: string;
  /** Deep levels are recorded but held until counsel approves. */
  held?: boolean;
  payoutBatchId?: string;
  note?: string;
  at: string;
}

export interface Compliance {
  /** Signed affiliate agreement template approved by counsel. */
  affiliateAgreement: boolean;
  /** Written compensation plan approved by counsel. */
  compPlan: boolean;
  /** Published income disclosure statement. */
  incomeDisclosure: boolean;
}

export interface Earner {
  id: string;
  /** Collected W-9 (US) or W-8 (non-US) before any payout. */
  taxFormOnFile: boolean;
  /** The earner's wallet address for USDC. Checked for shape only; the wallet service checks the rest. */
  walletAddress?: string;
  /** Payer fingerprints this earner has used, for the same-card block. */
  payerFingerprints?: string[];
}
