// Finding one of the member's own rows by their words, the same way the actions look it up.
import type { Draft } from "../draft.ts";
import { FILLERS } from "../fillers.ts";
import type { OpenItem } from "../types.ts";

const SHOWN = 4;
const SKIP = new Set([...FILLERS, "visit", "appointment", "appt", "calendar", "item", "called"]);

/** The words nothing else used, and claims them. */
export function freeWords(draft: Draft, field: string): string[] {
  const reply = draft.reply(field);
  let free = draft.low;
  for (const { from, to } of draft.used) free = free.slice(0, from) + " ".repeat(to - from) + free.slice(to);
  draft.take({ from: 0, to: draft.message.length });
  const source = reply ? reply.low : free;
  return source.split(/[^a-z0-9$]+/).filter((w) => w.length > 1 && !SKIP.has(w));
}

/** The one open calendar item all the words fit. */
export function itemNamed(draft: Draft, horseId: string | undefined, on: string | undefined): { said: string; item: OpenItem } {
  const words = freeWords(draft, "item").filter((w) => w.length > 2);
  const fits = draft.records.calendar.filter((r) =>
    (!horseId || r.horseIds.includes(horseId)) && (!on || r.on === on)
    && words.every((w) => r.title.toLowerCase().includes(w) || r.kind.toLowerCase().includes(w)));
  const hits = fits.filter((r, i) => fits.findIndex((o) => o.id === r.id) === i);
  if (!words.length) draft.ask("item", "Which calendar item do you mean?");
  const said = words.join(" ");
  if (!hits.length) draft.ask("item", `Nothing open on your calendar matches "${said}". What is it called there?`);
  if (hits.length > 1) draft.ask("item", `More than one matches "${said}": ${hits.slice(0, SHOWN).map((r) => `${r.title} (${r.on})`).join(", ")}. Which one?`);
  return { said, item: hits[0]! };
}
