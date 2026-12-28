// What the AI may read for the summary on Today: a numbered list of the member's own dates, most urgent first. Pure, unit-tested.
import { dayShort, dueWords, timeIn } from "../../../../lib/care-dates.ts";
import { NOT_A_HORSE } from "./not-a-horse.ts";
import { foldMissed, foldRepeats, type Missable } from "./missed.ts";

export type FactItem = Missable & { occursAt: string; title: string; endsOn: string; startsAt: string; allDay: boolean; animalIds: string[]; kind: string; missed?: number };
export type Fact = { n: number; id: string; at: string; title: string; on: string; late: boolean; horses: string[]; text: string };
export type FactsIn = { items: FactItem[]; names: Map<string, string>; today: string; until: string; tz: string; lang: "en" | "es"; max: number };

const WORDS = {
  en: { missed: (n: number) => `missed ${n} times`, me: "just me", barn: "whole barn", stock: "livestock", brand: "brand" },
  es: { missed: (n: number) => `perdido ${n} veces`, me: "solo yo", barn: "todo el establo", stock: "ganado", brand: "fierro" },
} as const;
const oneLine = (s: string) => s.replace(/[\s|]+/g, " ").trim();

export function summaryFacts({ items, names, today, until, tz, lang, max }: FactsIn): Fact[] {
  const w = WORDS[lang], locale = lang === "es" ? "es-US" : undefined;
  const late = foldMissed(items.filter((o) => o.endsOn < today));
  const ahead = foldRepeats(items.filter((o) => o.endsOn >= today && o.on <= until));
  const rows: FactItem[] = [...late, ...ahead];
  return rows.slice(0, max).map((o, i) => {
    const horses = o.animalIds.map((id) => names.get(id)).filter((n): n is string => Boolean(n));
    const missed = (o.missed ?? 1) > 1 ? `, ${w.missed(o.missed ?? 1)}` : "";
    const when = `${dueWords(o.on, today, lang)} (${dayShort(o.on, locale)}${o.allDay ? "" : `, ${timeIn(o.startsAt, tz)}`})${missed}`;
    const who = horses.length ? horses.join(", ") : o.kind === "personal" ? w.me : w[NOT_A_HORSE[o.kind] ?? "barn"];
    return { n: i + 1, id: o.id, at: o.occursAt, title: o.title, on: o.on, late: o.endsOn < today, horses, text: `${when} | ${oneLine(o.title)} | ${oneLine(who)}` };
  });
}

export const factList = (facts: Fact[]) => facts.map((f) => `${f.n}. ${f.text}`).join("\n");
