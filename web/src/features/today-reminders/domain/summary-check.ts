// Keeps only sentences the member's own dates back up. A sentence with a number, a name, a day or a horse that isn't in the dates it points at is dropped,
// so the summary can't say something the list doesn't. The same check runs for every model. Pure, unit-tested.
import { addDays } from "../../../../lib/care-dates.ts";
import type { Fact } from "./summary-facts.ts";
import { readSummary } from "./summary-reply.ts";

export type SummaryLine = { text: string; items: { id: string; at: string; title: string }[] };

const TEXT_MAX = 260;
const DAYS = [["sunday", "domingo"], ["monday", "lunes"], ["tuesday", "martes"], ["wednesday", "miércoles"], ["thursday", "jueves"], ["friday", "viernes"], ["saturday", "sábado"]];
const COUNTS = [["two", "dos"], ["three", "tres"], ["four", "cuatro"], ["five", "cinco"], ["six", "seis"], ["seven", "siete"], ["eight", "ocho"], ["nine", "nueve"], ["ten", "diez"], ["eleven", "once"], ["twelve", "doce"]];
const FIRST_COUNT = 2;
const LINK = /https?:|www\.|@|\.(?:com|net|org)\b/i;
const MONTHS = /^(?:january|february|march|april|may|june|july|august|september|october|november|december)$/i;
const LATE = /\b(?:overdue|late|missed|past due)\b|atrasad|vencid|de atraso/i;
const TODAY = /\b(?:today|tonight|hoy|esta noche)\b/i;
const TOMORROW = /\btomorrow\b|(?<!(?:la|esta) )\bmañana\b/i;

const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const weekday = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

function numbersOk(text: string, facts: Fact[]) {
  const known = new Set<number>(facts.flatMap((f): string[] => f.text.match(/\d+/g) ?? []).map(Number));
  known.add(facts.length).add(new Set(facts.flatMap((f) => f.horses)).size);
  const counted = wordsOf(text).flatMap((w) => { const i = COUNTS.findIndex((c) => c.includes(w)); return i === -1 ? [] : [i + FIRST_COUNT]; });
  return [...(text.match(/\d+/g) ?? []).map(Number), ...counted].every((n) => known.has(n));
}

function daysOk(text: string, facts: Fact[], today: string) {
  const said = wordsOf(text), next = addDays(today, 1);
  if (LATE.test(text) && !facts.some((f) => f.late)) return false;
  if (TODAY.test(text) && !facts.some((f) => f.on <= today)) return false;
  if (TOMORROW.test(text) && !facts.some((f) => f.on === next)) return false;
  return DAYS.every((names, d) => !names.some((n) => (said as string[]).includes(n)) || facts.some((f) => weekday(f.on) === d));
}

/** A capital inside a sentence is a name: it has to be in the dates. The first word of a sentence may be any word. */
function namesOk(text: string, facts: Fact[], horses: string[]) {
  const known = new Set(facts.flatMap((f) => wordsOf(f.text)));
  const inside = text.split(/(?<=[.!?:])\s+/).flatMap((s) => s.split(/\s+/).slice(1));
  const capital = inside.flatMap((w) => w.match(/\p{Lu}\p{L}+/gu) ?? []);
  if (!capital.every((w) => known.has(w.toLowerCase()) || MONTHS.test(w) || DAYS.flat().includes(w.toLowerCase()))) return false;
  const here = facts.map((f) => f.text).join(" ");
  return horses.every((h) => here.includes(h) || !new RegExp(`(?<!\\p{L})${h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u").test(text));
}

const tidy = (s: string) => s.replace(/[*_#`]+/g, "").replace(/\s*\[[\d,\s]+\]/g, "").replace(/\s+/g, " ").trim();

/** The sentences to show, or null when nothing the AI wrote holds up (the next model is asked then). */
export function checkSummary(reply: string, facts: Fact[], o: { horses: string[]; today: string; max: number }): SummaryLine[] | null {
  const seen = new Set<string>();
  const kept = readSummary(reply).flatMap((l) => {
    const text = tidy(l.text);
    const about = facts.filter((f) => l.items.includes(f.n));
    if (!text || text.length > TEXT_MAX || !about.length || seen.has(text) || LINK.test(text)) return [];
    if (!numbersOk(text, about) || !daysOk(text, about, o.today) || !namesOk(text, about, o.horses)) return [];
    seen.add(text);
    return [{ text, items: about.map((f) => ({ id: f.id, at: f.at, title: f.title })) }];
  }).slice(0, o.max);
  return kept.length ? kept : null;
}

/** A saved sentence stays only while every date it is about is still open. */
export const stillTrue = (lines: SummaryLine[], open: Set<string>) => lines.filter((l) => l.items.every((i) => open.has(i.id)));
