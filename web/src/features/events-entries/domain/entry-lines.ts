// The entry cart: what each line holds, what is worth saying before it is sent, and what it adds up to.
export type CartClass = {
  id: string; name: string; feeCents: number; team: boolean; spotsLeft: number | null; offered: boolean; minAge: number | null; maxAge: number | null; membership: string | null; maxPerRider: number | null;
  registeredOnly: boolean; registry: string | null; minHorseAge: number | null; maxHorseAge: number | null; showYear: number;
};
export type CartHorse = { id: string; label: string; papers: string[]; registered?: boolean; foalYear?: number | null };
export type Line = { key: number; classId: string; horse: string; horseName: string; rider: string; pref: string; role: string; notes: string; riderAge: string; regNumber: string };
export type SentLine = { class_id: string; animal_id: string | null; horse_name: string | null; rider_name: string | null; start_pref: string; team_role: string | null; notes: string | null; rider_age: number | null; horse_reg_number: string | null };
export type PastLine = { className: string; horse: string | null; horseName: string | null; rider: string | null; pref: string };

export const canPick = (c: CartClass) => c.spotsLeft === null || c.spotsLeft > 0 || c.offered;
export const blankLine = (key: number, o: Partial<Line> = {}): Line => ({ key, classId: "", horse: "", horseName: "", rider: "", pref: "none", role: "", notes: "", riderAge: "", regNumber: "", ...o });

export function ageWords(c: Pick<CartClass, "minAge" | "maxAge">): string | null {
  if (c.minAge != null && c.maxAge != null) return `Riders ${c.minAge} to ${c.maxAge}`;
  if (c.minAge != null) return `Riders ${c.minAge} and up`;
  return c.maxAge != null ? `Riders ${c.maxAge} and under` : null;
}
export type HorseRules = Pick<CartClass, "registeredOnly" | "registry" | "minHorseAge" | "maxHorseAge">;
function horseAgeWords({ minHorseAge: min, maxHorseAge: max }: HorseRules): string | null {
  if (min != null && max != null) return `Horses ${min} to ${max} years old`;
  if (min != null) return `Horses ${min} years old and up`;
  return max != null ? `Horses ${max} years old and under` : null;
}
/** What a class asks of the horse, in words. */
export const horseRuleWords = (c: HorseRules): string[] =>
  [c.registeredOnly && `Registered horses only${c.registry ? ` (${c.registry})` : ""}`, horseAgeWords(c)].filter((x): x is string => Boolean(x));
/** Every horse turns a year older on January 1, so its age at a show goes by the year alone. */
function wrongAge(c: CartClass, h: CartHorse | undefined): string | null {
  if (!h?.foalYear) return null;
  const age = c.showYear - h.foalYear;
  const outside = (c.minHorseAge != null && age < c.minHorseAge) || (c.maxHorseAge != null && age > c.maxHorseAge);
  return outside ? `This horse is ${age} at this show, outside the ages for this class` : null;
}
export const needsRiderAge = (c: CartClass | undefined) => c != null && (c.minAge != null || c.maxAge != null);
export const needsRegNumber = (c: CartClass | undefined, h: CartHorse | undefined) => Boolean(c?.registeredOnly) && !h?.registered;
export const regWords = (horse_registered: boolean | null): string | null => (horse_registered === false ? "Unregistered" : null);

/** Things to know about a line before it is sent. */
export function lineNotes(l: Line, c: CartClass | undefined, h: CartHorse | undefined): string[] {
  if (!c) return [];
  return [ageWords(c), ...horseRuleWords(c), l.horse ? wrongAge(c, h) : null, c.membership && `Needs ${c.membership}`, c.maxPerRider != null && `${c.maxPerRider} ${c.maxPerRider === 1 ? "horse" : "horses"} per rider`,
    c.offered ? "A spot is held for you" : c.spotsLeft != null && `${c.spotsLeft} ${c.spotsLeft === 1 ? "spot" : "spots"} left`, ...(l.horse && h ? h.papers : [])].filter((x): x is string => Boolean(x));
}
export const cartTotal = (lines: Line[], classes: CartClass[]) => lines.reduce((sum, l) => sum + (classes.find((c) => c.id === l.classId)?.feeCents ?? 0), 0);

/** Last show's entries, matched to this show by class name. Lines whose class isn't offered here are left out. */
export function sameAsLast(past: PastLine[], classes: CartClass[], horses: CartHorse[], firstKey: number): Line[] {
  const seen = new Set<string>();
  return past.flatMap((p, i) => {
    const c = classes.find((x) => canPick(x) && x.name.trim().toLowerCase() === p.className.trim().toLowerCase());
    const mark = `${c?.id}|${p.horse ?? p.horseName}|${p.rider}`;
    if (!c || seen.has(mark)) return [];
    seen.add(mark);
    const known = horses.some((h) => h.id === p.horse);
    return [blankLine(firstKey + i, { classId: c.id, horse: known ? p.horse ?? "" : "", horseName: known ? "" : p.horseName ?? "", rider: p.rider ?? "", pref: p.pref })];
  });
}

const PREFS = new Set(["early", "middle", "late"]);
const NAME_MAX = 120, NOTES_MAX = 500;
export const REG_MAX = 60, RIDER_AGE_MAX = 120;
const UUID = /^[0-9a-f-]{36}$/i;
const cut = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;
const riderAge = (v: unknown) => { const t = cut(v, NAME_MAX), n = Number(t); return t && Number.isInteger(n) && n >= 0 && n <= RIDER_AGE_MAX ? n : null; };
/** Reads what the cart posted. Answers words when a line can't be sent. */
export function readLines(raw: string): { lines: SentLine[] } | { problem: string } {
  let list: unknown;
  try { list = JSON.parse(raw); } catch { list = null; }
  if (!Array.isArray(list) || !list.length) return { problem: "Pick a class to enter." };
  const lines: SentLine[] = [];
  for (const l of list as Partial<Line>[]) {
    if (!UUID.test(l.classId ?? "")) return { problem: "Pick a class to enter." };
    const animal = UUID.test(l.horse ?? "") ? l.horse ?? null : null;
    const name = cut(l.horseName, NAME_MAX);
    if (!animal && !name) return { problem: "Pick your horse, or type the horse's name." };
    lines.push({ class_id: l.classId ?? "", animal_id: animal, horse_name: animal ? null : name, rider_name: cut(l.rider, NAME_MAX), start_pref: PREFS.has(l.pref ?? "") ? l.pref ?? "none" : "none",
      team_role: l.role === "header" || l.role === "heeler" ? l.role : null, notes: cut(l.notes, NOTES_MAX),
      rider_age: riderAge(l.riderAge), horse_reg_number: cut(l.regNumber, REG_MAX) });
  }
  return { lines };
}
