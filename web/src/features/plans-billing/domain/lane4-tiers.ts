// Four-tier residual math. Live splits, pool share, and hold days come from the database.
const BARE_4 = 4;
const BARE_10_000 = 10_000;
export const TIER_COUNT = BARE_4;

export function tierShareCents(grossCents: number, poolBps: number, tierBps: number): number {
  return Math.floor((grossCents * poolBps * tierBps) / (BARE_10_000 * BARE_10_000));
}

export function accrueFourTiers(
  grossCents: number,
  poolBps: number,
  tierBps: readonly number[],
  inviterChain: readonly string[],
): { recipient: string; tier: number; cents: number }[] {
  const out: { recipient: string; tier: number; cents: number }[] = [];
  // Same count as horsegpt.affiliate_tier_cents: running totals, so the levels always add up to the pool.
  const poolCents = Math.round((grossCents * poolBps) / BARE_10_000);
  const paidThrough = (bps: number) => Math.round((poolCents * Math.min(bps, BARE_10_000)) / BARE_10_000);
  let before = 0;
  for (let i = 0; i < TIER_COUNT; i++) {
    const recipient = inviterChain[i];
    const bps = tierBps[i];
    if (!recipient || bps === undefined) break;
    out.push({ recipient, tier: i + 1, cents: paidThrough(before + bps) - paidThrough(before) });
    before += bps;
  }
  return out;
}

export function selfReferralBlocked(yallsId: string, inviterId: string | null): boolean {
  return Boolean(inviterId) && yallsId === inviterId;
}
