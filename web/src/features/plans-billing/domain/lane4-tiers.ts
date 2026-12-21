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
  for (let i = 0; i < TIER_COUNT; i++) {
    const recipient = inviterChain[i];
    const bps = tierBps[i];
    if (!recipient || bps === undefined) break;
    out.push({ recipient, tier: i + 1, cents: tierShareCents(grossCents, poolBps, bps) });
  }
  return out;
}

export function selfReferralBlocked(yallsId: string, inviterId: string | null): boolean {
  return Boolean(inviterId) && yallsId === inviterId;
}
