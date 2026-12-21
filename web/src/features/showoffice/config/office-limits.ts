// Named ShowOffice limits. Live copies live in horsegpt.lane2_rules and system_settings.
export const OFFICE_LIMITS = {
  drawGapRuns: 5,
  divisionFour: 4,
  divisionFive: 5,
  dSplitSeconds: 1,
  halfSplitMs: 500,
  necThresholdCents: 200000,
  payoutFirstPctKey: "payout_first_pct",
  firstPct: 60,
  msPerSecond: 1000,
} as const;

export const PERCENT_WHOLE = 100;
