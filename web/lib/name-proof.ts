// Why two names are one person, in plain words. Pure, so the person page, the admin list and the tests share it.
export type Proof = { reason?: string | null; horses: number | null; checks: number | null; first_year?: number | null; last_year?: number | null };

const WORDS = {
  en: { to: "to", one: "rode the same horse", many: (n: number) => `rode ${n} of the same horses`, checks: (n: number) => `${n} identical ${n === 1 ? "check" : "checks"} in PRCA and WPRA records` },
  es: { to: "a", one: "montó el mismo caballo", many: (n: number) => `montó ${n} de los mismos caballos`, checks: (n: number) => `${n} ${n === 1 ? "premio idéntico" : "premios idénticos"} en los registros de PRCA y WPRA` },
} as const;

export function proofLine(p: Proof, lang: keyof typeof WORDS = "en"): string {
  const w = WORDS[lang];
  const years = p.first_year ? (p.last_year && p.last_year !== p.first_year ? `${p.first_year} ${w.to} ${p.last_year}` : String(p.first_year)) : null;
  return [
    p.reason || null,
    p.horses ? (p.horses === 1 ? w.one : w.many(p.horses)) : null,
    p.checks ? `${w.checks(p.checks)}${years ? `, ${years}` : ""}` : null,
  ].filter(Boolean).join(" · ");
}
