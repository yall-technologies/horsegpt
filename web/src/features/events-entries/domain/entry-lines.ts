// The entry cart: what each line holds, what is worth saying before it is sent, and what it adds up to.
export type CartClass = {
  id: string; name: string; feeCents: number; team: boolean; spotsLeft: number | null; offered: boolean; minAge: number | null; maxAge: number | null; membership: string | null; maxPerRider: number | null;
};
export type CartHorse = { id: string; label: string; papers: string[] };
export type Line = { key: number; classId: string; horse: string; horseName: string; rider: string; pref: string; role: string; notes: string };
export type SentLine = { class_id: string; animal_id: string | null; horse_name: string | null; rider_name: string | null; start_pref: string; team_role: string | null; notes: string | null };
export type PastLine = { className: string; horse: string | null; horseName: string | null; rider: string | null; pref: string };

export const canPick = (c: CartClass) => c.spotsLeft === null || c.spotsLeft > 0 || c.offered;
export const blankLine = (key: number, o: Partial<Line> = {}): Line => ({ key, classId: "", horse: "", horseName: "", rider: "", pref: "none", role: "", notes: "", ...o });

export function ageWords(c: Pick<CartClass, "minAge" | "maxAge">): string | null {
  if (c.minAge != null && c.maxAge != null) return `Riders ${c.minAge} to ${c.maxAge}`;
  if (c.minAge != null) return `Riders ${c.minAge} and up`;
  return c.maxAge != null ? `Riders ${c.maxAge} and under` : null;
}
/** Things to know about a line. None of them stops the entry: the show office has the last word. */
export function lineNotes(l: Line, c: CartClass | undefined, h: CartHorse | undefined): string[] {
  if (!c) return [];
  return [ageWords(c), c.membership && `Needs ${c.membership}`, c.maxPerRider != null && `${c.maxPerRider} ${c.maxPerRider === 1 ? "horse" : "horses"} per rider`,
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
const UUID = /^[0-9a-f-]{36}$/i;
const cut = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;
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
      team_role: l.role === "header" || l.role === "heeler" ? l.role : null, notes: cut(l.notes, NOTES_MAX) });
  }
  return { lines };
}
