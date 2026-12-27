// Words and order for insurance policies and their claims.
export const CLAIM_STATUS = { open: "Open", paid: "Paid", denied: "Denied", closed: "Closed" } as const;
export type ClaimStatus = keyof typeof CLAIM_STATUS;
export const CLAIM_KEYS = Object.keys(CLAIM_STATUS) as ClaimStatus[];

export type Choice = { key: string; name: string };
export type CoverLine = { key: string; limitCents: number | null; note: string | null };
export type Claim = { id: string; day: string; what: string; askedCents: number | null; paidCents: number | null; status: ClaimStatus; number: string | null };
export type Policy = {
  id: string; kind: string; company: string | null; number: string | null; agent: string | null; claimPhone: string | null;
  coversCents: number | null; deductibleCents: number | null; premiumCents: number | null; starts: string | null; ends: string | null;
  notes: string | null; horseId: string | null; noticeHours: number | null; agentPageId: string | null; paperId: string | null; showInsured: boolean;
  covers: CoverLine[]; claims: Claim[];
};

/** An Admin list, "mortality=Mortality; theft=Theft". A piece without both sides is left out. */
export function choicesIn(list: string): Choice[] {
  return list.split(";").flatMap((piece) => {
    const at = piece.indexOf("=");
    const key = piece.slice(0, at).trim().toLowerCase(), name = piece.slice(at + 1).trim();
    return at > 0 && key && name ? [{ key, name }] : [];
  });
}
/** The name behind a key. One an admin has since taken off the list still reads as words. */
export const nameOf = (list: readonly Choice[], key: string): string =>
  list.find((c) => c.key === key)?.name ?? (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, " ");

/** Still running and ending soonest first, then ones with no end day, then ended ones, newest first. */
export function endingFirst<T extends { ends: string | null }>(list: T[], today: string): T[] {
  const group = (p: T) => (p.ends === null ? 1 : p.ends >= today ? 0 : 2);
  return [...list].sort((a, b) => group(a) - group(b) || (group(a) === 2 ? (b.ends ?? "").localeCompare(a.ends ?? "") : (a.ends ?? "").localeCompare(b.ends ?? "")));
}
