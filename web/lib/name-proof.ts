// Why two names are one person, in plain words. Pure, so the person page, the admin list and the tests share it.
export type Proof = { reason?: string | null; horses: number | null; checks: number | null; first_year?: number | null; last_year?: number | null };

export function proofLine(p: Proof): string {
  const years = p.first_year ? (p.last_year && p.last_year !== p.first_year ? `${p.first_year} to ${p.last_year}` : String(p.first_year)) : null;
  return [
    p.reason || null,
    p.horses ? (p.horses === 1 ? "rode the same horse" : `rode ${p.horses} of the same horses`) : null,
    p.checks ? `${p.checks} identical ${p.checks === 1 ? "check" : "checks"} in PRCA and WPRA records${years ? `, ${years}` : ""}` : null,
  ].filter(Boolean).join(" · ");
}
