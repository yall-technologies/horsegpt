// The question of the day: what time won a class at a real show. The day itself decides the show and the choices, so everybody gets the same one.
import { createHash } from "node:crypto";
import type { BestRules } from "../../../../lib/best-results.ts";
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

type Show = { name: string; src: string; ref: string };
type HeldShow = Show & { discipline: string | null; start_date: string | null; results: number | null };

/** The shows of this sport that have run and have results, each once, starting where the day says. */
export function showsToAsk<T extends HeldShow>(day: string, sport: string, shows: T[]): T[] {
  const ran = shows.filter((s) => (s.results ?? 0) > 0 && s.start_date !== null && s.start_date <= day && s.discipline?.toLowerCase() === sport.toLowerCase());
  const held = [...new Map(ran.map((s) => [`${s.src}|${s.ref}`, s])).values()];
  const start = dayNumber(day, "show") % Math.max(held.length, 1);
  return [...held.slice(start), ...held.slice(0, start)];
}

/** A barrel show also runs poles, goats and roping. A class named after another sport in Admin's list, or won in a time this sport can't have, isn't asked. */
function fitsSport(sport: { name: string; rules: BestRules }) {
  const own = sport.name.toLowerCase();
  const others = [...sport.rules.sports.keys()].filter((s) => s !== own).map((s) => s.replace(/s$/, ""));
  const range = sport.rules.sports.get(own);
  return (name: string, win: number) => !others.some((s) => name.toLowerCase().includes(s)) && (!range || (win >= range.from && win <= range.to));
}

/** One round of one class, never an average. Null when the show has no class with a timed winner. The right time can stand anywhere, and it is not always the fastest. */
export function questionFrom(day: string, show: Show, lines: ShowLine[], sport?: { name: string; rules: BestRules }): { question: Question; answer: number } | null {
  const classes = [...Map.groupBy(lines.filter((l) => l.class_name && !isTotal(l)), classRound)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const fits = sport ? fitsSport(sport) : () => true;
  const won = whatItTook(classes).find((w) => fits(w.group, w.win));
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
