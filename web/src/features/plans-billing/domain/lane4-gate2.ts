// Gate 2 payout lock: InviteClub can show Pending/Held/Released while USDC stays locked.
export type Gate2Row = {
  agreementVersion: string | null;
  agreementSigned: boolean;
  lockboxTax: boolean;
  kycKyb: boolean;
  ofacClear: boolean;
  adminQualified: boolean;
  holdUntilMs: number | null;
  dualKeyCount: number;
  signatures: number;
};

export type Gate2Stage = "pending" | "held" | "released";

export function gate2Stage(row: Gate2Row, nowMs: number): Gate2Stage {
  if (!row.agreementSigned || !row.agreementVersion) return "pending";
  if (!row.lockboxTax || !row.kycKyb || !row.ofacClear || !row.adminQualified) return "held";
  if (row.holdUntilMs !== null && row.holdUntilMs > nowMs) return "held";
  if (row.signatures < row.dualKeyCount) return "held";
  return "released";
}

export function payoutReleaseAllowed(row: Gate2Row, nowMs: number): boolean {
  return gate2Stage(row, nowMs) === "released";
}
