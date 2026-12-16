// Registry name check helpers for /sales/name-check. Pure. The rules are guidance common to AQHA
// (20 characters at most counting spaces; letters, numbers and spaces only). The breed association decides.

export const NAME_MAX = 20;

export type RuleCheck = { ok: boolean; length: number; problems: string[] };

export function normalizeName(s: string): string {
  return String(s ?? "").toUpperCase().replace(/\s+/g, " ").trim();
}

export function checkNameRules(raw: string): RuleCheck {
  const name = normalizeName(raw);
  const problems: string[] = [];
  if (!name) problems.push("Type a name.");
  if (name.length > NAME_MAX) problems.push(`It's ${name.length} characters; the limit is ${NAME_MAX}, counting spaces.`);
  const bad = [...new Set(name.replace(/[A-Z0-9 ]/g, "").split(""))];
  if (bad.length) problems.push(`Use letters, numbers and spaces only (remove ${bad.map((c) => `"${c}"`).join(", ")}).`);
  if (/^\d+$/.test(name.replace(/ /g, ""))) problems.push("A name can't be numbers only.");
  return { ok: problems.length === 0, length: name.length, problems };
}

// Small words that make weak name halves on their own.
const SMALL = new Set(["A", "AN", "THE", "OF", "N", "AND", "TO", "IN", "ON", "MY", "BE", "IS", "IT", "FOR", "R", "OR", "AT", "BY"]);

function words(s: string | null | undefined): string[] {
  return normalizeName(String(s ?? "")).replace(/[^A-Z0-9 ]/g, "").split(" ").filter((w) => w && !SMALL.has(w));
}

// Name ideas from the sire's and dam's names, the way breeders usually build them: a word from each side,
// a possessive sire word, or one side's two-word phrase plus a word from the other. Each idea follows the
// rules above, is unique, and is not the sire's or dam's own name. Deterministic order (best-looking first).
export function suggestNames(sire: string | null | undefined, dam: string | null | undefined, max = 8): string[] {
  const s = words(sire);
  const d = words(dam);
  if (!s.length && !d.length) return [];
  const out: string[] = [];
  const skip = new Set([normalizeName(String(sire ?? "")), normalizeName(String(dam ?? ""))]);
  const add = (n: string) => {
    const name = normalizeName(n);
    if (!name || skip.has(name) || out.includes(name) || !checkNameRules(name).ok) return;
    const parts = name.split(" ");
    if (new Set(parts).size !== parts.length) return; // "FAME FAME"
    out.push(name);
  };
  const sLead = s[0];
  const sLast = s[s.length - 1];
  const dLead = d[0];
  const dLast = d[d.length - 1];
  if (sLead && dLast) add(`${sLead} ${dLast}`);
  if (sLast && dLead) add(`${sLast} ${dLead}`);
  if (sLead && dLead) add(`${sLead.endsWith("S") ? sLead : `${sLead}S`} ${dLead}`);
  if (s.length >= 2 && dLast) add(`${s[0]} ${s[1]} ${dLast}`);
  if (d.length >= 2 && sLast) add(`${sLast} ${d[d.length - 2]} ${dLast}`);
  if (sLast && dLast) add(`${sLast}S ${dLast}`);
  for (const a of s) for (const b of d) add(`${a} ${b}`);
  for (const a of d) for (const b of s) add(`${a} ${b}`);
  return out.slice(0, max);
}
