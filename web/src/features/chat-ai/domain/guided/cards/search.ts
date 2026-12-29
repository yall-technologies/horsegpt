// "Records that mention ...": for words no card knows that stand in the member's own records. Always true: it only quotes them.
import { dollars } from "../../../../../../lib/expense-csv.ts";
import { fold, tokens } from "../pieces/index.ts";
import { FIRST_DAY, type Card, type MyRecords } from "../records.ts";
import { during, joined, listed, on, within } from "./format.ts";
import { about, label, type Ctx } from "./scope.ts";
import { SPECS } from "./topics.ts";
import type { Topic } from "./words.ts";

/** Kinds whose story is often told on another kind of record. */
const LOOSE: Topic[] = ["vet", "medication", "therapy", "feed"];

const SHORTEST = 4, STEM = 5, ENDING = 3, MOST_ENDING = 4, MOST_HITS = 12;
/** Words too everyday to find anything by. */
const PLAIN = new Set(("first second third never worst best most least more less make made earn earned much many same other better good bad average before after between next last spring summer fall autumn winter "
  + "won't win won wins place placed score scored time times seconds place weekend money winnings earnings rate name sell sold buy bought worth price").split(" "));

/** "insured" and "insurance" are one word here, and so are "stitches" and "stitched". */
export const stem = (word: string) => word.slice(0, Math.max(STEM, word.length - ENDING));
/** Words that ask for something no card works out. */
const CHANGES = new Set("first second third never worst best most least fewest average cheapest priciest oldest youngest fastest slowest won win wins place placed score scored sell worth price".split(" "));
export const changesIt = (word: string) => CHANGES.has(word);

export const searchable = (word: string) => word.length >= SHORTEST && !PLAIN.has(word) && /^\p{L}+$/u.test(word);

export const found = (text: string, word: string) =>
  tokens(text).some((t) => { const w = t.w.replace(/'s$/, ""); return w.startsWith(stem(word)) && w.length - word.length <= MOST_ENDING; });

type Hit = { kind?: string; on: string; horseIds: string[]; search: string; line: string };

const quoted = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");

function hits(records: MyRecords): Hit[] {
  const care: Hit[] = (records.care?.rows ?? []).map((r) => {
    const d = r.details, said = quoted([r.title, d.product, d.findings, d.result, d.givenBy]);
    return { kind: r.kind, on: r.date, horseIds: r.animalId ? [r.animalId] : [], search: said,
      line: `care record: ${said}${r.cost ? `, ${dollars(Math.round(r.cost * CENTS))}` : ""}` };
  });
  const money: Hit[] = (records.expenses?.rows ?? []).map((e) => ({
    on: e.date, horseIds: e.splits.length ? e.splits.map((s) => s.animalId) : e.animalId ? [e.animalId] : [],
    search: quoted([e.vendor, e.notes, e.kind === INSURANCE ? INSURANCE : null]), line: `money: ${dollars(e.cents)}${e.kind === INSURANCE ? " for insurance" : ""}${e.vendor ? ` to ${e.vendor}` : ""}${e.notes ? ` (${e.notes})` : ""}`,
  }));
  const dates: Hit[] = (records.calendar?.rows ?? []).map((e) => ({
    on: e.on, horseIds: e.horseIds, search: e.title, line: `calendar, ${e.status}: "${e.title}"`,
  }));
  const rides: Hit[] = (records.rides?.rows ?? []).map((l) => {
    const said = quoted([l.what, l.notes]);
    return { on: l.on_date, horseIds: l.animal_id ? [l.animal_id] : [], search: said, line: `ride log: ${said}${l.minutes ? `, ${l.minutes} minutes` : ""}` };
  });
  return [...care, ...money, ...dates, ...rides];
}
const CENTS = 100;
/** The kind of cost says this even when the vendor and notes do not. */
const INSURANCE = "insurance";

/** Does any record hold this word? */
export const mentioned = (records: MyRecords, word: string) => hits(records).some((h) => found(h.search, word));

/** For words that stand nowhere in the records: says where it looked, and claims no more than that. */
export function noMention(ctx: Ctx, words: readonly string[]): Card | null {
  const { care, expenses, calendar, rides } = ctx.records, parts = [care, expenses, calendar, rides];
  if (!words.length || parts.some((p) => !p || p.failed || p.cut) || expenses!.start !== FIRST_DAY || rides!.start !== FIRST_DAY) return null;
  if (words.some((w) => mentioned(ctx.records, w))) return null;
  const said = `"${words.join('" or "')}"`;
  return { id: "search-none", words: [...words], asks: `Do my records say anything about ${said}?`, about: about(ctx), href: "/records",
    text: `I looked for ${said} in your care records, expenses, calendar and ride log and did not find it. It could be written another way there.` };
}

/** One card listing the records that hold every word, or none. */
export function searchCards(ctx: Ctx, words: readonly string[]): Card[] {
  const parts = [ctx.records.care, ctx.records.expenses, ctx.records.calendar, ctx.records.rides];
  if (!words.length || parts.some((p) => p?.failed)) return [];
  const strict = ctx.asked.topics.filter((t) => !LOOSE.includes(t));
  const ids = new Set(ctx.horses.map((h) => h.id));
  const rows = hits(ctx.records)
    .filter((h) => words.every((w) => found(h.search, fold(w))))
    // "Fall flu shot" is about shots, so a worming that says "fall" is no answer.
    .filter((h) => !strict.length || (h.kind !== undefined && strict.some((t) => SPECS[t].kinds.includes(h.kind!))))
    // With a horse named: that horse's records and the barn-wide ones.
    .filter((h) => (!ctx.named || !h.horseIds.length || h.horseIds.some((id) => ids.has(id))) && within(h.on, ctx.asked.period))
    .sort((a, b) => b.on.localeCompare(a.on));
  if (!rows.length || rows.length > MOST_HITS) return [];
  const names = (h: Hit) => joined(ctx.records.horses.rows.filter((x) => h.horseIds.includes(x.id)).map((x) => label(ctx, x)));
  const said = `"${words.join('" and "')}"`, more = parts.some((p) => p?.cut) ? " There are more records than I can read at once, so there may be others." : "";
  return [{
    id: "search", words: [...words], asks: `What do my records say about ${said} (who, when, how much)?`, about: about(ctx), href: "/records",
    text: `Records that mention ${said}${ctx.named ? ` for ${about(ctx)}` : ""}${during(ctx.asked.period)}: ${listed(rows.map((h) => `${on(h.on, ctx.today)}${names(h) ? `, ${names(h)}` : ""}, ${h.line}`))}.${more}`,
  }];
}
