// What the AI is told about a show: short plain facts worked out from the database rows. Only relative imports: tests load this.
import { money } from "../../../../lib/producer-core.ts";

type Cents = number | string | null;
export type TodayRow = {
  event_id: string; event_name: string; starts_on: string; entries: number; new_entries: number; scratched: number; waiting: number; not_checked_in: number;
  taken_cents: Cents; due_cents: Cents; classes_to_draw: number; classes_to_close: number; sponsor_asks: number; unpaid_people: number;
};
export type PlanRow = { division: string; sort: number; purse_cents: Cents; pcts: (number | string)[]; entries: number };
export type NextRow = { draw_position: number; back_number: string | null; rider_name: string | null; horse_name: string | null; drag_before: boolean | null };
export type DueRow = { payee_name: string | null; due_cents: Cents };
export type MoneyRow = { line: string; amount_cents: Cents };
export type Pick<T> = { one: T } | { ask: string[] };

/** The one the member means: by the words they typed, else the only one there is. Otherwise ask which. */
export function pickByName<T>(rows: readonly T[], nameOf: (row: T) => string, typed?: string): Pick<T> {
  const words = (typed ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length ? rows.filter((r) => words.every((w) => nameOf(r).toLowerCase().includes(w))) : [...rows];
  const exact = hits.filter((r) => nameOf(r).toLowerCase() === words.join(" "));
  const found = exact.length === 1 ? exact : hits;
  const [first] = found;
  return found.length === 1 && first !== undefined ? { one: first } : { ask: (hits.length ? hits : rows).map(nameOf) };
}

const n = (v: Cents) => Number(v ?? 0);

export function todayAnswer(r: TodayRow) {
  return {
    event: r.event_name, starts: r.starts_on, entries: r.entries, new_since_yesterday: r.new_entries, scratched: r.scratched, waiting_on_the_office: r.waiting,
    not_checked_in: r.not_checked_in, entry_fees_charged: money(r.due_cents), money_taken_in: money(r.taken_cents),
    classes_to_draw: r.classes_to_draw, classes_to_close_out: r.classes_to_close, sponsor_requests: r.sponsor_asks, people_still_owed_prize_money: r.unpaid_people,
  };
}

/** Each place's dollars, rounded so a division's places add up to its purse. */
export function placeAmounts(purseCents: number, pcts: readonly number[]): string[] {
  let before = 0;
  return pcts.map((pct) => {
    const upTo = before + pct;
    const cents = Math.round((purseCents * upTo) / 100) - Math.round((purseCents * before) / 100);
    before = upTo;
    return money(cents);
  });
}

export function payoutAnswer(className: string, ruleName: string, byRule: boolean, plan: readonly PlanRow[]) {
  const sorted = [...plan].sort((a, b) => a.sort - b.sort);
  return {
    class: className, rule: ruleName, entries: sorted[0]?.entries ?? 0,
    purse: money(sorted.reduce((sum, d) => sum + n(d.purse_cents), 0)),
    divisions: sorted.map((d) => ({ division: d.division, purse: money(d.purse_cents), places_paid: placeAmounts(n(d.purse_cents), d.pcts.map(Number)) })),
    note: byRule
      ? "These are the amounts with the entries there are now. They change if entries change or a place is not filled."
      : "This class is paid by hand, not by a rule. These amounts only show what the rule would give.",
  };
}

export function upNextAnswer(className: string, rows: readonly NextRow[]) {
  if (!rows.length) return { class: className, note: "Nobody is left in the draw. Either it isn't drawn yet or every run is saved." };
  return {
    class: className,
    next_up: rows.map((r) => ({
      draw: r.draw_position, back_number: r.back_number ?? "none", rider: r.rider_name ?? "no name", horse: r.horse_name ?? "no name",
      ...(r.drag_before ? { before_this_run: "arena drag" } : {}),
    })),
  };
}

export function leftToPayAnswer(rows: readonly DueRow[]) {
  const owed = rows.filter((r) => n(r.due_cents) > 0);
  return {
    left_to_hand_over: money(owed.reduce((sum, r) => sum + n(r.due_cents), 0)),
    people_owed: owed.length,
    amounts_with_no_name: owed.filter((r) => !r.payee_name).length,
    note: owed.length ? "Only official results count." : "Nothing is left to pay from the official results.",
  };
}

export function moneyCheckAnswer(rows: readonly MoneyRow[]) {
  const at = (line: string) => n(rows.find((r) => r.line === line)?.amount_cents ?? 0);
  const open: string[] = [];
  const notFinal = at("open_classes");
  if (notFinal > 0) open.push(`${notFinal} ${notFinal === 1 ? "class isn't" : "classes aren't"} final yet, so the numbers can still change.`);
  const gap = at("purse_gap");
  if (gap > 0) open.push(`${money(gap)} of the purses is not worked out to a winner yet.`);
  if (gap < 0) open.push(`Winners add up to ${money(-gap)} more than the purses.`);
  const collect = at("left_to_collect");
  if (collect > 0) open.push(`${money(collect)} is still to collect from entries and extras.`);
  if (collect < 0) open.push(`${money(-collect)} more was taken in than was charged.`);
  const pay = at("left_to_pay");
  if (pay > 0) open.push(`${money(pay)} of prize money is still to hand over.`);
  if (pay < 0) open.push(`${money(-pay)} more prize money was handed over than was won.`);
  if (at("unclaimed") > 0) open.push(`${money(at("unclaimed"))} in checks has not been cashed.`);
  return { cash_that_should_be_in_hand: money(at("in_hand")), still_open: open.length ? open : ["Nothing looks open."] };
}
