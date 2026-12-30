// Words and order for insurance policies and their claims.
export const POLICY_KINDS = { mortality: "Mortality", medical: "Major medical", liability: "Liability", property: "Property", trailer: "Trailer", other: "Other" } as const;
export const CLAIM_STATUS = { open: "Open", paid: "Paid", denied: "Denied", closed: "Closed" } as const;
export type PolicyKind = keyof typeof POLICY_KINDS;
export type ClaimStatus = keyof typeof CLAIM_STATUS;
export const POLICY_KEYS = Object.keys(POLICY_KINDS) as PolicyKind[];
export const CLAIM_KEYS = Object.keys(CLAIM_STATUS) as ClaimStatus[];
export const POLICY_LIMITS = { company: 120, number: 60, agent: 160, phone: 40, claim: 500 } as const;

export type Claim = { id: string; day: string; what: string; askedCents: number | null; paidCents: number | null; status: ClaimStatus };
export type Policy = {
  id: string; kind: PolicyKind; company: string | null; number: string | null; agent: string | null; claimPhone: string | null;
  coversCents: number | null; deductibleCents: number | null; premiumCents: number | null; starts: string | null; ends: string | null;
  notes: string | null; horseId: string | null; status: string; claims: Claim[];
};

/** Still running and ending soonest first, then ones with no end day, then ended ones, newest first. */
export function endingFirst<T extends { ends: string | null }>(list: T[], today: string): T[] {
  const group = (p: T) => (p.ends === null ? 1 : p.ends >= today ? 0 : 2);
  return [...list].sort((a, b) => group(a) - group(b) || (group(a) === 2 ? (b.ends ?? "").localeCompare(a.ends ?? "") : (a.ends ?? "").localeCompare(b.ends ?? "")));
}
