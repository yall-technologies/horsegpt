import type { Compliance, RulesVersion } from './types.ts';

/**
 * DRAFT rules from the Dec 12, 2026 improved plan: a pool of one third of net revenue,
 * split 40/30/20/10 across four levels, paid after 30 days, level 1 in cash and deeper levels held.
 * NOT APPROVED. Kinnon and the company's lawyer set the real numbers. Until then payouts stay off
 * because DRAFT_COMPLIANCE is all false.
 */
export const DRAFT_RULES: RulesVersion = {
  id: 'draft-2026-12-12',
  effectiveFrom: '2026-01-01T00:00:00Z',
  poolNumerator: 1,
  poolDenominator: 3,
  levelBps: [4000, 3000, 2000, 1000],
  maturationDays: 30,
  cashLevels: 1,
  minPayoutCents: 2000,
};

export const DRAFT_COMPLIANCE: Compliance = {
  affiliateAgreement: false,
  compPlan: false,
  incomeDisclosure: false,
};
