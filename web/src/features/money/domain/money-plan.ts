// Bills, budgets and goals: the date and money arithmetic the screens need. Pure, with no imports, so the unit tests can run it.

export const REPEATS = { none: "Doesn't repeat", weekly: "Every week", biweekly: "Every 2 weeks", monthly: "Every month", quarterly: "Every 3 months", twice_a_year: "Twice a year", yearly: "Every year" } as const;
export type Repeats = keyof typeof REPEATS;
export const REPEAT_KEYS = Object.keys(REPEATS) as Repeats[];
/** The most days ahead a reminder can be. The same limit the database holds. */
export const REMIND_MAX_DAYS = 30;

const WEEK_DAYS = 7;
const FORTNIGHT_DAYS = 14;
const YEAR_MONTHS = 12;
const DAY_MS = 86_400_000;
const PERCENT = 100;
const MONTH_STEP = { monthly: 1, quarterly: 3, twice_a_year: 6, yearly: 12 } as const;

const parts = (ymd: string) => ymd.split("-").map(Number) as [number, number, number];
const ymdOf = (ms: number) => new Date(ms).toISOString().slice(0, "0000-00-00".length);

/** The due day after this one, the same answer as the database's money_next_due. day is the day of the month the bill
 *  is really due on: the 31st falls on the last day of a short month and goes back to the 31st after it. */
export function nextDue(due: string, repeats: Repeats, day: number): string | null {
  const [y, m, d] = parts(due);
  if (repeats === "none") return null;
  if (repeats === "weekly" || repeats === "biweekly") return ymdOf(Date.UTC(y, m - 1, d) + (repeats === "weekly" ? WEEK_DAYS : FORTNIGHT_DAYS) * DAY_MS);
  const month = m - 1 + MONTH_STEP[repeats];
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return ymdOf(Date.UTC(y, month, Math.min(day, last)));
}

export type Coming = { amountCents: number; dueOn: string; repeats: Repeats; dueDay: number; repeatUntil: string | null };

/** What the open bills come to up to and including a day: each one that is due (late ones too) and its repeats after it. */
export function billsDueBy(bills: Coming[], last: string): { cents: number; count: number } {
  let cents = 0;
  let count = 0;
  for (const b of bills) {
    let day: string | null = b.dueOn;
    while (day && day <= last) {
      cents += b.amountCents;
      count += 1;
      day = nextDue(day, b.repeats, b.dueDay);
      if (day && b.repeatUntil && day > b.repeatUntil) day = null;
    }
  }
  return { cents, count };
}

export type BudgetState = "over" | "near" | "under";
/** nearPercent is the Admin setting: from that share of the budget on, it counts as nearly used. */
export const budgetState = (spentCents: number, budgetCents: number, nearPercent: number): BudgetState =>
  spentCents > budgetCents ? "over" : spentCents * PERCENT >= budgetCents * nearPercent ? "near" : "under";

/** What to set aside each month to make the date: what is left, over the months until then (this month counts when
 *  there is no whole month left). null when there is no date, nothing is left, or the date has passed. */
export function monthlyToSave(targetCents: number, savedCents: number, by: string | null, today: string): number | null {
  const left = targetCents - savedCents;
  if (!by || left <= 0 || by < today) return null;
  const [ty, tm] = parts(today);
  const [endYear, endMonth] = parts(by);
  return Math.ceil(left / Math.max(1, (endYear - ty) * YEAR_MONTHS + endMonth - tm));
}
