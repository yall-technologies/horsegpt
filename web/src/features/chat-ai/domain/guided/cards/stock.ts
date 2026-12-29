// Cards about cattle and other stock: how many head, and what one head has been used for.
import { plainWords } from "../../../../../core/ai/plain-words.ts";
import { covers, type Card, type Stock } from "../records.ts";
import { askedFor, during, listed, on, plural, unread, within } from "./format.ts";
import { stockDayCards } from "./stock-days.ts";
import type { Ctx } from "./scope.ts";

const GONE = ["sold", "died"];
const KINDS: [RegExp, string, string | null, string][] = [
  [/\bsteers?\b/i, "cattle", "steer", "steers"], [/\bheifers?\b/i, "cattle", "heifer", "heifers"], [/\bbulls?\b/i, "cattle", "bull", "bulls"],
  [/\b(?:cattle|cows)\b/i, "cattle", null, "cattle"], [/\bgoats?\b/i, "goat", null, "goats"], [/\bsheep\b/i, "sheep", null, "sheep"],
];

export const tagsIn = (message: string, rows: readonly Stock[]) => {
  const said = plainWords(message.replace(/#/g, " "));
  return rows.filter((s) => said.includes(plainWords(s.tag)));
};

function uses(ctx: Ctx, head: Stock): Card[] {
  const use = ctx.records.stockUse, period = ctx.asked.period;
  if (!use || (period && !covers(use, period.start, period.end))) return [];
  const rows = use.rows.filter((u) => u.stock_id === head.id && u.used_on <= ctx.today && within(u.used_on, period)).sort((a, b) => b.used_on.localeCompare(a.used_on));
  const when = period ? during(period) : ` since ${on(use.start, ctx.today)}`, runs = rows.reduce((sum, u) => sum + u.runs, 0);
  const text = use.failed ? unread("stock use log") : use.cut ? "The stock use log is too long for me to read all of it, so I can't add it up."
    : rows.length ? `Number ${head.tag} has ${plural(runs, "run")} logged${when}. Last used ${on(rows[0]!.used_on, ctx.today)}. Days used: ${listed(rows.map((u) => `${on(u.used_on, ctx.today)}, ${plural(u.runs, "run")}`))}.`
      : `No use is logged for number ${head.tag}${when}.`;
  return [{ id: `stock-use-${head.id}`, words: ["run", "runs", "used", "use", "tag", "last", head.tag], about: `number ${head.tag}`, href: `/stock/${head.id}`,
    asks: `How many runs has number ${head.tag} had${askedFor(period)}, and when was it last used?`, text }];
}

const NEVER = /\b(?:never|not|no|aint|ain't|hasn't|hasnt|haven't|havent)\b[^?.]*\b(?:run|used|worked)\b|\bunused\b/i;

/** Head with nothing in the use log. The log is only read a year back, and the card says so. */
function unused(ctx: Ctx, rows: readonly Stock[], plain: string, unsure: string): Card[] {
  const use = ctx.records.stockUse;
  if (!use || ctx.asked.period) return [];
  const used = new Set(use.rows.filter((u) => u.used_on <= ctx.today).map((u) => u.stock_id));
  const idle = rows.filter((s) => !used.has(s.id));
  const text = use.failed ? unread("stock use log") : use.cut ? "The stock use log is too long for me to read all of it, so I can't say."
    : idle.length ? `No runs or use logged since ${on(use.start, ctx.today)} for: ${listed(idle.map((s) => `number ${s.tag}${s.color ? ` (${s.color})` : ""}`))}.`
      : rows.length ? `Every one of your ${plain} has use logged since ${on(use.start, ctx.today)}.` : `Your stock list has no ${plain}.`;
  return [{ id: "stock-unused", words: ["never", "not", "run", "used", "at all", "unused"], about: "stock", href: "/stock", asks: `Which of my ${plain} have not been run or used?`, text: `${text}${use.failed || use.cut ? "" : unsure}` }];
}

export const MOST = /\b(?:most|least|fewest)\b(?! recent)/i;

/** Every head with its runs, most first, so "most" and "least" both stand in it. */
function mostUsed(ctx: Ctx, rows: readonly Stock[]): Card[] {
  const use = ctx.records.stockUse;
  if (!use || use.failed || use.cut || ctx.records.stock!.failed || ctx.records.stock!.cut) return [];
  const runs = rows.filter((s) => !GONE.includes(s.status)).map((s) => ({ s, n: use.rows.filter((u) => u.stock_id === s.id && u.used_on <= ctx.today).reduce((sum, u) => sum + u.runs, 0) }));
  if (!runs.length) return [];
  return [{ id: "stock-most", words: ["most", "least", "used", "runs", "run"], about: "stock", href: "/stock", asks: "Which head have been used the most and the least?",
    text: `Runs logged since ${on(use.start, ctx.today)}, most first: ${listed(runs.sort((a, b) => b.n - a.n).map(({ s, n }) => `number ${s.tag}, ${plural(n, "run")}`))}.` }];
}

export function stockCards(ctx: Ctx): Card[] {
  const stock = ctx.records.stock;
  if (!stock) return [];
  const named = tagsIn(ctx.message, stock.rows);
  if (named.length && !stock.failed) return named.flatMap((head) => uses(ctx, head));
  const days = ctx.asked.period || ctx.asked.compares ? stockDayCards(ctx, stock.rows) : [];
  if (days.length || ctx.asked.period) return days;
  if (MOST.test(ctx.message)) return mostUsed(ctx, stock.rows);
  const [, kind, sex, plain] = KINDS.find(([re]) => re.test(ctx.message)) ?? [null, null, null, "head of stock"];
  const rows = stock.rows.filter((s) => (!kind || s.kind === kind) && (!sex || s.sex === sex));
  const here = rows.filter((s) => !GONE.includes(s.status)), gone = rows.length - here.length;
  const noSex = sex ? stock.rows.filter((s) => s.kind === kind && !s.sex && !GONE.includes(s.status)).length : 0;
  if (NEVER.test(ctx.message)) {
    if (stock.failed || stock.cut) return [];
    if (!noSex) return unused(ctx, here, plain, "");
    // With no sex on file, any of them could be one, so look at all of that kind and say so.
    const all = stock.rows.filter((s) => s.kind === kind && !GONE.includes(s.status));
    return unused(ctx, all, "cattle", ` Your stock list does not say which are ${plain}, so this looks at all your cattle.`);
  }
  const by = new Map<string, number>();
  for (const s of here) by.set(s.kind === "other" ? s.kind_other ?? "other" : s.kind, (by.get(s.kind === "other" ? s.kind_other ?? "other" : s.kind) ?? 0) + 1);
  const text = stock.failed ? unread("stock list") : stock.cut ? "Your stock list is too long for me to count here. The stock page shows it."
    : `Your stock list has ${here.length} ${plain}${!kind && here.length ? ` (${[...by].map(([k, n]) => `${k} ${n}`).join(", ")})` : ""}.`
      + `${gone ? ` ${gone} more ${gone === 1 ? "is" : "are"} marked sold or died.` : ""}${noSex ? ` ${noSex} have no sex on file.` : ""}`;
  return [{ id: "stock-count", words: ["how many", "count", "head", "cattle", "stock", "steers", "goats", "heifers", "bulls", "sheep", "cows"], about: "stock", href: "/stock",
    asks: `How many ${plain} do I have?`, text }];
}
