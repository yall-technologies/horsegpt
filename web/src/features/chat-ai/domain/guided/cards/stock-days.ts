// Cards about a day's work on the cattle: how many runs were logged, on which head, and how that compares with the day before it.
import { covers, type Card, type Stock, type UseRow } from "../records.ts";
import { askedFor, during, listed, on, plural, unread, within } from "./format.ts";
import type { Ctx } from "./scope.ts";

const WORDS = ["run", "runs", "ran", "head", "used", "total", "how many", "work", "worked"];
const sum = (rows: readonly UseRow[]) => rows.reduce((n, u) => n + u.runs, 0);

export function stockDayCards(ctx: Ctx, stock: readonly Stock[]): Card[] {
  const use = ctx.records.stockUse, period = ctx.asked.period;
  if (!use || (period && !covers(use, period.start, period.end))) return [];
  const card = (id: string, extra: string[], asks: string, text: () => string): Card => ({
    id: `stock-${id}`, words: [...WORDS, ...extra], asks, about: "stock", href: "/stock",
    text: use.failed ? unread("stock use log") : use.cut ? "The stock use log is too long for me to read all of it, so I can't add it up." : text(),
  });
  const past = use.rows.filter((u) => u.used_on <= ctx.today), rows = past.filter((u) => within(u.used_on, period));
  const tag = (id: string) => stock.find((s) => s.id === id)?.tag;
  const heads = (some: readonly UseRow[]) => [...new Set(some.map((u) => u.stock_id))];
  const byHead = (some: readonly UseRow[]) => listed(heads(some).map((id) => `${tag(id) ? `number ${tag(id)}` : "a head not on the list"}, ${plural(sum(some.filter((u) => u.stock_id === id)), "run")}`));
  const days = [...new Set(past.map((u) => u.used_on))].sort().reverse(), of = (day: string) => past.filter((u) => u.used_on === day);
  const out: Card[] = [];
  if (period) {
    out.push(card("days", [], `How many cattle runs were logged${askedFor(period)}, and on which head?`, () => (rows.length
      ? `Your stock use log has ${plural(sum(rows), "run")} on ${heads(rows).length} head${during(period)}: ${byHead(rows)}.` : `No stock use is logged${during(period)}.`)));
  }
  const newest = days.find((d) => within(d, period)), before = newest && days.find((d) => d < newest);
  if (newest && (!period || period.start === period.end)) {
    const make = () => {
      const now = sum(of(newest)), head = `Your stock use log has ${plural(now, "run")} on ${on(newest, ctx.today)}`;
      if (!before) return `${head}, and no day before that to compare it with.`;
      const then = sum(of(before)), way = now === then ? "the same number" : `${Math.abs(now - then)} ${now > then ? "more" : "fewer"}`;
      return `${head} and ${then} the time before, ${on(before, ctx.today)}. That is ${way}.`;
    };
    const compare = card("compare", ["more", "less", "fewer", "than", "last time", "before", "compared"], "How do the cattle runs that day compare with the time before?", make);
    if (ctx.asked.compares) out.unshift(compare); else out.push(compare);
  }
  return out;
}
