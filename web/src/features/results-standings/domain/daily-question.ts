// The question of the day: what time won a class at a real show. The day itself decides the show and the choices, so everybody gets the same one.
import { createHash } from "node:crypto";
import { whatItTook, type ShowLine } from "./event-depth.ts";
import { isTotal } from "./lines.ts";

export type Question = { show: string; src: string; ref: string; class_name: string; choices: number[] };
const CHOICES = 4;
const THOUSAND = 1000;
// The choices stand 0.1 to 0.7 seconds apart, decided by the day.
const GAP_LEAST = 100;
const GAP_SPREAD = 600;
const HEX = 16;
const DIGITS = 8;

/** A steady number for a day and a purpose. */
export const dayNumber = (day: string, what: string) => parseInt(createHash("sha256").update(`${day}|${what}`).digest("hex").slice(0, DIGITS), HEX);

const classRound = (l: ShowLine) => [l.class_name, l.go_round && /^\d+$/.test(l.go_round) ? `Go-round ${l.go_round}` : l.go_round].filter(Boolean).join(" · ");

/** One round of one class, never an average. Null when the show has no class with a timed winner. The right time can stand anywhere, and it is not always the fastest. */
export function questionFrom(day: string, show: { name: string; src: string; ref: string }, lines: ShowLine[]): { question: Question; answer: number } | null {
  const classes = [...Map.groupBy(lines.filter((l) => l.class_name && !isTotal(l)), classRound)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const won = classes.map(([name, ls]) => whatItTook([[name, ls]])[0]).find((w) => w !== undefined);
  if (!won) return null;
  const answer = dayNumber(day, "spot") % CHOICES;
  const gap = (GAP_LEAST + (dayNumber(day, "gap") % GAP_SPREAD)) / THOUSAND;
  const choices = Array.from({ length: CHOICES }, (_, i) => Math.round((won.win + (i - answer) * gap) * THOUSAND) / THOUSAND);
  return { question: { show: show.name, src: show.src, ref: show.ref, class_name: won.group, choices }, answer };
}

/** Right answers in a row up to the newest day. Today not answered yet doesn't break it. */
export function streakOf(guesses: { asked_on: string; was_right: boolean }[], yesterday: string): number {
  const sorted = [...guesses].sort((a, b) => b.asked_on.localeCompare(a.asked_on));
  if (!sorted[0] || sorted[0].asked_on < yesterday) return 0;
  let n = 0;
  let want: string | null = null;
  for (const g of sorted) {
    if (!g.was_right || (want !== null && g.asked_on !== want)) break;
    n += 1;
    want = dayBefore(g.asked_on);
  }
  return n;
}
const DAY_MS = 86_400_000;
const DAY_END = 10;
export const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - DAY_MS).toISOString().slice(0, DAY_END);
