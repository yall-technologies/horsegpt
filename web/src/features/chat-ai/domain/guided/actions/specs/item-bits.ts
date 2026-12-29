// Finding one of the member's own rows by their words, the same way the actions look it up.
import { CARE_WORDS } from "../care-words.ts";
import type { Draft } from "../draft.ts";
import { FILLERS } from "../fillers.ts";
import { label } from "../horse.ts";
import type { OpenItem } from "../types.ts";

const SHOWN = 4;
const SKIP = new Set([...FILLERS, "visit", "appointment", "appt", "calendar", "item", "called"]);
// Loose nouns: "the vet thing" says what sort, not which one.
const VAGUE = new Set(["thing", "stuff", "deal", "one"]);
const BARN = new Set(["everybody", "everyone", "everybody's", "everyone's", "all"]);
const HEALTH = new Set(["vet_visit", "float", "dental_exam", "coggins", "vaccine", "deworm"]);
// The action's own lookup drops these before it matches.
const LOOKUP_SKIPS = new Set(["the", "for", "and", "visit", "appointment"]);

/** The words nothing else used, and claims them. */
export function freeWords(draft: Draft, field: string): string[] {
  const reply = draft.reply(field);
  let free = draft.low;
  for (const { from, to } of draft.used) free = free.slice(0, from) + " ".repeat(to - from) + free.slice(to);
  draft.take({ from: 0, to: draft.message.length });
  const source = reply ? reply.low : free;
  return source.split(/[^a-z0-9$]+/).filter((w) => w.length > 1 && !SKIP.has(w));
}

const SHORT_WORD = 3; // too short to have an ending taken off
/** The title or kind holds the word, or the word names that sort of care ("wormed" fits a deworming item). */
function holds(item: OpenItem, word: string): boolean {
  const text = `${item.title} ${item.kind}`.toLowerCase();
  if (text.includes(word) || (word.length > SHORT_WORD && [word.replace(/(?:ed|ing|s)$/, ""), word.replace(/([a-z])\1(?:ed|ing)$/, "$1")].some((stem) => stem.length > 2 && text.includes(stem)))) return true;
  return CARE_WORDS.some((c) => c.pattern.test(word) && c.kind === item.kind);
}

const once = (rows: OpenItem[]) => rows.filter((r, i) => rows.findIndex((o) => o.id === r.id) === i);
const list = (rows: OpenItem[]) => rows.slice(0, SHOWN).map((r) => `${r.title} (${r.on})`).join(", ");

/** What to hand the action so that its own lookup lands on this item and no other. */
function handle(rows: OpenItem[], item: OpenItem, words: string[]): string | null {
  for (const said of [words.join(" "), item.title.toLowerCase()]) {
    const asked = said.split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !LOOKUP_SKIPS.has(w));
    const fits = once(rows.filter((r) => asked.every((w) => r.title.toLowerCase().includes(w) || r.kind.toLowerCase().includes(w))));
    if (asked.length && fits.length === 1 && fits[0]!.id === item.id) return said;
  }
  return null;
}

/** The one open calendar item all the words fit. */
export function itemNamed(draft: Draft, horseId: string | undefined, on: string | undefined): { said: string; item: OpenItem; needsDay: boolean } {
  const all = freeWords(draft, "item").filter((w) => w.length > 2);
  const vague = all.some((w) => VAGUE.has(w)), barn = all.some((w) => BARN.has(w));
  const words = all.filter((w) => !VAGUE.has(w) && !BARN.has(w));
  const rows = draft.records.calendar.filter((r) => (!horseId || r.horseIds.includes(horseId)) && (!on || r.on === on));
  const hits = once(rows.filter((r) => (!barn || !r.horseIds.length) && words.every((w) => holds(r, w))));
  if (!words.length) draft.ask("item", "Which calendar item do you mean?");
  const said = words.join(" ");
  if (vague) {
    const overdue = rows.filter((r) => r.on < draft.today && HEALTH.has(r.kind) && words.some((w) => w === "vet" || holds(r, w))).sort((a, b) => b.on.localeCompare(a.on));
    const near = once([...hits, ...overdue]);
    draft.ask("item", near.length ? `Which one do you mean: ${list(near)}?` : `Nothing open on your calendar matches "${said}". What is it called there?`);
  }
  if (!hits.length) draft.ask("item", `Nothing open on your calendar matches "${said}". What is it called there?`);
  let item = hits[0]!;
  if (hits.length > 1) {
    // "Trim Goldie" beside the "Trim due" the app made for the same day: the one that carries the horse's name.
    const horse = draft.horses.find((h) => h.id === horseId);
    const own = horse ? hits.filter((r) => r.title.toLowerCase().includes(label(horse).toLowerCase())) : [];
    const same = hits.every((r) => r.on === hits[0]!.on && r.kind === hits[0]!.kind);
    if (own.length !== 1 || !same) draft.ask("item", `More than one matches "${said}": ${list(hits)}. Which one?`);
    item = own[0]!;
  }
  const name = handle(rows, item, words);
  return { said: name ?? item.title.toLowerCase(), item, needsDay: !name };
}
