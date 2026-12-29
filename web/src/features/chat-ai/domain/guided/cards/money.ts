// Cards about money the member wrote down: totals, the last expense, and where it went. Sums are done here, in cents.
import { dollars, KIND_LABEL, type ExpenseKind } from "../../../../../../lib/expense-csv.ts";
import { plainWords } from "../../../../../core/ai/plain-words.ts";
import { longDate } from "../../../../../../lib/care-dates.ts";
import { covers, FIRST_DAY, LAST_DAY, type Card, type Expense } from "../records.ts";
import { askedFor, during, listed, on, plural, unread } from "./format.ts";
import { about, label, type Ctx } from "./scope.ts";

const YEAR_CHARS = 4, MONTH_CHARS = 7;
const TOO_MANY = "There are more expenses than I can read at once, so I can't add them up. The Money page can.";
const kindName = (kind: string) => KIND_LABEL[kind as ExpenseKind] ?? kind;

const SHORTEST_NAME = 4;
/** What a business does or sells says nothing about which one it is. */
const TRADE = new Set(("vet veterinary equine animal clinic hospital feed feeds tack supply supplies store barn barns farm farms ranch hay horse horses farrier shoeing service services company "
  + "trailer trailers repair welding insurance training stable stables tractor western saddle saddles fuel station arena county show shows sale sales dental mobile and the with association club").split(" "));
/** The words of a name that tell one business from another. "Dell's" is said "Dell" or "Dells". */
const tellingWords = (vendor: string) => plainWords(vendor.replace(/['\u2019]s\b/g, "")).trim().split(" ").filter((w) => w.length >= SHORTEST_NAME && !TRADE.has(w));

/** The vendors on file that the message names. */
export function vendorsIn(message: string, rows: readonly Expense[]): string[] {
  const said = plainWords(message);
  const all = [...new Set(rows.flatMap((e) => (e.vendor?.trim() ? [e.vendor.trim()] : [])))];
  const full = all.filter((v) => said.includes(plainWords(v)));
  if (full.length) return full;
  // One telling word of the name ("Ostrander") is enough when only one vendor has it.
  return all.filter((v) => tellingWords(v).some((w) => [w, `${w}s`, `${w} s`].some((form) => said.includes(` ${form} `)) && all.filter((other) => tellingWords(other).includes(w)).length === 1));
}

/** Words narrower than the category they fall in: the total is only of the expenses that say them. */
const NARROW = ["hay", "grain", "pellet", "shaving", "straw", "diesel", "blanket", "saddle", "coggins"];
const ENTRY_LINES = 6;

const textOf = (e: Expense) => plainWords(`${e.vendor ?? ""} ${e.notes ?? ""}`);
const says = (e: Expense, word: string) => new RegExp(` ${word}(?:s|es)? `).test(textOf(e));

/** The narrow words to filter by. Hay and grain together are simply the feed. */
export function narrowIn(message: string): string[] {
  const said = plainWords(message), found = NARROW.filter((w) => new RegExp(` ${w}s? `).test(said));
  return found.includes("hay") && found.includes("grain") ? found.filter((w) => w !== "hay" && w !== "grain") : found;
}

/** What this expense cost the horses asked about. All of it when no horse is named. */
function part(ctx: Ctx, e: Expense): number {
  if (!ctx.named) return e.cents;
  const ids = new Set(ctx.horses.map((h) => h.id));
  if (e.splits.length) return e.splits.reduce((sum, s) => sum + (ids.has(s.animalId) ? s.cents : 0), 0);
  return e.animalId && ids.has(e.animalId) ? e.cents : 0;
}

const total = (rows: readonly Expense[], of: (e: Expense) => number) => rows.reduce((sum, e) => sum + of(e), 0);

function breakdown(rows: readonly Expense[], of: (e: Expense) => number): string {
  const by = new Map<string, number>();
  for (const e of rows) if (of(e)) by.set(kindName(e.kind), (by.get(kindName(e.kind)) ?? 0) + of(e));
  return listed([...by].sort((a, b) => b[1] - a[1]).map(([name, cents]) => `${name} ${dollars(cents)}`));
}

/** The stretches a card is made for: the one asked, or this month, this year and all of it. */
function stretches(ctx: Ctx): { id: string; start: string; end: string; words: string; asks?: string }[] {
  if (ctx.asked.period) return [{ id: "period", ...ctx.asked.period, words: during(ctx.asked.period), asks: askedFor(ctx.asked.period) }];
  const year = ctx.today.slice(0, YEAR_CHARS), month = ctx.today.slice(0, MONTH_CHARS);
  return [
    { id: "all", start: FIRST_DAY, end: LAST_DAY, words: " in all" },
    { id: "year", start: `${year}-01-01`, end: `${year}-12-31`, words: ` this year (${year})` },
    { id: "month", start: `${month}-01`, end: `${month}-31`, words: " this month" },
  ];
}

export function moneyCards(ctx: Ctx, extraWords: readonly string[] = []): Card[] {
  const money = ctx.records.expenses;
  if (!money) return [];
  const kind = ctx.asked.moneyKind, vendors = vendorsIn(ctx.message, money.rows);
  const narrow = [...narrowIn(ctx.message), ...extraWords];
  const what = `${kind ? ` on ${kindName(kind)}` : ""}${narrow.length ? ` mentioning "${narrow.join('" or "')}"` : ""}${vendors.length ? ` with ${vendors.join(" or ")}` : ""}${ctx.named ? ` for ${about(ctx)}` : ""}`;
  const nothing = `No ${kind ? `${kindName(kind).toLowerCase()} ` : ""}expenses${what.replace(kind ? ` on ${kindName(kind)}` : "", "")}`;
  const words = ["spend", "spent", "cost", "paid", "pay", "bill", "expense", "money", "how much", "total"];
  const out: Card[] = [];
  const fits = (e: Expense, s: { start: string; end: string }) => e.date >= s.start && e.date <= s.end && (!kind || e.kind === kind)
    && (!vendors.length || vendors.includes(e.vendor?.trim() ?? "")) && (!narrow.length || narrow.some((w) => says(e, w)));
  const { period, against } = ctx.asked;
  if (period && against) {
    if (!covers(money, against.start, period.end)) return [];
    const sum = (s: { start: string; end: string }) => total(money.rows.filter((e) => fits(e, s)), (e) => part(ctx, e));
    const now = sum(period), then = sum(against), way = now === then ? "the same" : `${dollars(Math.abs(now - then))} ${now > then ? "more" : "less"}`;
    return [{ id: "money-compare", words, about: about(ctx), href: "/money", asks: `Did I spend more${what} ${period.words} than ${against.words}?`,
      text: money.failed ? unread("money records") : money.cut ? TOO_MANY : `Your money records show ${dollars(now)} spent${what}${during(period)}, and ${dollars(then)}${during(against)}. That is ${way}.` }];
  }
  for (const s of stretches(ctx)) {
    if (!covers(money, s.start, s.end)) continue;
    const wide = money.rows.filter((e) => e.date >= s.start && e.date <= s.end && (!kind || e.kind === kind)
      && (!vendors.length || vendors.includes(e.vendor?.trim() ?? "")));
    const rows = narrow.length ? wide.filter((e) => narrow.some((w) => says(e, w))) : wide;
    const others = narrow.length && kind ? wide.filter((e) => !rows.includes(e) && part(ctx, e) !== 0) : [], rest = others.length;
    const mine = rows.filter((e) => part(ctx, e) !== 0), sum = total(rows, (e) => part(ctx, e));
    const card = (id: string, extra: string[], asks: string, text: string): Card => ({
      id: `money-${id}-${s.id}`, words: [...words, ...extra], asks, about: about(ctx), href: "/money", text: money.failed ? unread("money records") : text,
    });
    const untied = ctx.named ? total(rows.filter((e) => !e.animalId && !e.splits.length), (e) => e.cents) : 0;
    const extra = untied ? ` There is also ${dollars(untied)}${what.replace(` for ${about(ctx)}`, "")} not marked for any horse, which is not in that.` : "";
    const left = rest ? ` ${plural(rest, `other ${kindName(kind!)} expense does`, `other ${kindName(kind!)} expenses do`)} not mention that (${dollars(total(others, (e) => part(ctx, e)))}) and ${rest === 1 ? "is" : "are"} not in the total.` : "";
    const lines = (kind || narrow.length || vendors.length) && mine.length > (narrow.length ? 0 : 1) && mine.length <= ENTRY_LINES
      ? ` They are: ${listed(mine.map((e) => `${dollars(part(ctx, e))}${e.vendor ? ` to ${e.vendor}` : ""} on ${longDate(e.date)}`))}.` : "";
    out.push(card("total", s.id === "all" ? ["all time", "ever"] : [s.words.trim()], `How much did I spend${what}${s.asks ?? s.words}?`,
      money.cut ? TOO_MANY : mine.length ? `Your money records show ${dollars(sum)} spent${what}${s.words}, from ${plural(mine.length, "expense")}.${lines}${left}${extra}`
        : `${nothing}${s.id === "all" ? "" : s.words} are in your money records.${left}${extra}`));
    if (s.id === "year" || s.id === "month") continue;
    const last = [...mine].filter((e) => e.date <= ctx.today).sort((a, b) => b.date.localeCompare(a.date))[0];
    out.push(card("last", ["last", "latest", "most recent", "when"], `What was my last expense${what}${s.id === "all" ? "" : s.asks ?? s.words}, and when?`,
      last ? `Your last expense${what}${s.id === "all" ? "" : s.words}: ${dollars(part(ctx, last))} on ${on(last.date, ctx.today)}, marked ${kindName(last.kind)}${last.vendor ? `, paid to ${last.vendor}` : ""}.`
        : money.cut ? TOO_MANY : `${nothing}${s.id === "all" ? "" : s.words} are in your money records.`));
    if (!mine.length) continue;
    if (!kind) out.push(card("kinds", ["on what", "category", "categories", "breakdown", "where did it go"], `What did I spend money on${what}${s.asks ?? s.words}?`,
      money.cut ? TOO_MANY : `Spending${what}${s.words} by category: ${breakdown(rows, (e) => part(ctx, e))}.`));
    if (!ctx.named && ctx.horses.length > 1) {
      const each = ctx.horses.map((h) => ({ h, cents: total(rows, (e) => part({ ...ctx, named: true, horses: [h] }, e)) })).filter((x) => x.cents);
      const loose = total(rows.filter((e) => !e.animalId && !e.splits.length), (e) => e.cents);
      out.push(card("horses", ["each horse", "per horse", "by horse"], `How much did I spend on each horse${s.asks ?? s.words}?`,
        money.cut ? TOO_MANY : `Spending${what} by horse${s.words}: ${listed(each.map((x) => `${label(ctx, x.h)} ${dollars(x.cents)}`)) || "nothing is marked for a horse"}.${loose ? ` Not marked for any horse: ${dollars(loose)}.` : ""}`));
    }
  }
  return out;
}
