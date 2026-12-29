// "Records that mention ...": for words no card knows that stand in the member's own records. Always true: it only quotes them.
import { dollars } from "../../../../../../lib/expense-csv.ts";
import { fold, tokens } from "../../../../../core/ai/guided/index.ts";
import type { Card, MyRecords } from "../records.ts";
import { during, joined, listed, on, within } from "./format.ts";
import { about, label, type Ctx } from "./scope.ts";

const SHORTEST = 4, MOST_ENDING = 4, MOST_HITS = 12;
/** Words too everyday to find anything by. */
const PLAIN = new Set(("first second third never worst best most least more less make made earn earned much many same other better good bad average before after between next last "
  + "won't win won wins place placed score scored time times seconds place weekend money winnings earnings rate name sell sold buy bought worth price").split(" "));

export const searchable = (word: string) => word.length >= SHORTEST && !PLAIN.has(word) && /^\p{L}+$/u.test(word);

const found = (text: string, word: string) =>
  tokens(text).some((t) => { const w = t.w.replace(/'s$/, ""); return w.startsWith(word) && w.length - word.length <= MOST_ENDING; });

type Hit = { on: string; horseIds: string[]; search: string; line: string };

const quoted = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");

function hits(records: MyRecords): Hit[] {
  const care: Hit[] = (records.care?.rows ?? []).map((r) => {
    const d = r.details, said = quoted([r.title, d.product, d.findings, d.result, d.givenBy]);
    return { on: r.date, horseIds: r.animalId ? [r.animalId] : [], search: said,
      line: `care record: ${said}${r.cost ? `, ${dollars(Math.round(r.cost * CENTS))}` : ""}` };
  });
  const money: Hit[] = (records.expenses?.rows ?? []).map((e) => ({
    on: e.date, horseIds: e.splits.length ? e.splits.map((s) => s.animalId) : e.animalId ? [e.animalId] : [],
    search: quoted([e.vendor, e.notes]), line: `money: ${dollars(e.cents)}${e.vendor ? ` to ${e.vendor}` : ""}${e.notes ? ` (${e.notes})` : ""}`,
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

/** Does any record hold this word? */
export const mentioned = (records: MyRecords, word: string) => hits(records).some((h) => found(h.search, word));

/** One card listing the records that hold every word, or none. */
export function searchCards(ctx: Ctx, words: readonly string[]): Card[] {
  const parts = [ctx.records.care, ctx.records.expenses, ctx.records.calendar, ctx.records.rides];
  if (!words.length || parts.some((p) => p?.failed)) return [];
  const ids = new Set(ctx.horses.map((h) => h.id));
  const rows = hits(ctx.records)
    .filter((h) => words.every((w) => found(h.search, fold(w))))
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
