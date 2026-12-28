// Feed board extras (pure, no database): when each feeding is due, "what changed" notes, printable charts and the
// gradual feed change plan. The database keeps the rows; this file only works out words and dates.
import { unitWord } from "./unit-words.ts";
import { addDays, weekday } from "./care-dates.ts";

/** Where every number below comes from. Opened and read 2026-12-16 unless it says otherwise. */
export const FEED_SOURCES = [
  { label: "University of Minnesota Extension: Ten things you should know about feeding the mature horse", url: "https://extension.umn.edu/horse-nutrition/ten-things-you-should-know-about-feeding-mature-horse",
    supports: "Replace only 20 to 25 percent of the current feed every other day when changing hay or grain type; a complete change takes a week or more.", checked: "checked 2026-12-16" },
  { label: "University of Missouri Extension G2807: Feeding the horse", url: "https://extension.missouri.edu/publications/g2807",
    supports: "Change feeds gradually over a week or more; a horse going onto a new type of feed is brought up to the full amount in a week to 10 days.", checked: "checked 2026-12-16" },
  { label: "eXtension Horses: Changing the diet of horses", url: "https://horses.extension.org/changing-the-diet-of-horses/",
    supports: "New feed replaces the old at 25 percent every other day (six days in all) for hay or grain; grain amounts go up about half a pound a day.", checked: "checked 2026-12-16" },
  { label: "Feeding times on the board (7 AM, noon, 5 PM, 8 PM; 60 minutes of grace)", url: "https://horsegpt.com",
    supports: "These are only this app's defaults for when a feeding looks late. They are not a health number. Not from a source.", checked: "app default, not a health number" },
] as const;

export const FEED_DUE: Record<string, string> = { morning: "07:00", noon: "12:00", evening: "17:00", night: "20:00" };
export const FEED_GRACE_MIN = 60;
export const minutes = (hm: string) => { const [h = 0, m] = hm.split(":").map(Number); return h * 60 + (m || 0); };

/** Not yet fed and more than the grace past its usual time (today only). */
export function feedLate(time: string, ticked: boolean, nowHm: string, isToday = true): boolean {
  if (ticked || !isToday || !FEED_DUE[time]) return false;
  return minutes(nowHm) > minutes(FEED_DUE[time]) + FEED_GRACE_MIN;
}
export const clockWords = (hm: string) => { const [h = 0, m] = hm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

// ---- what changed ------------------------------------------------------------------------------
export type ItemHistory = {
  id: string; planId: string; kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean;
  startsOn: string | null; stopsOn: string | null; createdOn: string; createdBy: string | null;
  replaces: string | null; was: { product: string; amount: number | null; unit: string | null; soaked: boolean } | null;
  gradual: { step: number; of: number; pct: number } | null;
};
export type FeedChange = { planId: string; text: string; since: string; by: string | null; tone: "new" | "stopped" | "switching" };
export const CHANGE_DAYS = 3;
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const sinceWord = (ymd: string, today: string) => (ymd >= today ? "today" : ymd === addDays(today, -1) ? "yesterday" : DAY[weekday(ymd)]);
const qty = (n: number) => String(Math.round(n * 100) / 100);
const what = (i: { kind: string; product: string }) => (i.kind === "grain" || i.kind === "hay" ? (i.product.toLowerCase().includes(i.kind) ? i.product : `${i.kind} (${i.product})`) : i.product);

/** Plain-words notes for changes in the last 3 days, and the feed switch in progress. */
export function feedChanges(items: ItemHistory[], today: string): FeedChange[] {
  const out: FeedChange[] = [];
  const replaced = new Set(items.map((i) => i.replaces).filter(Boolean) as string[]);
  for (const i of items) {
    if (i.gradual) {
      if ((!i.startsOn || i.startsOn <= today) && (!i.stopsOn || i.stopsOn >= today) && i.gradual.pct < 100) {
        out.push({ planId: i.planId, tone: "switching", since: i.startsOn ?? today, by: i.createdBy, text: `Switching feed: step ${i.gradual.step} of ${i.gradual.of}, ${i.gradual.pct}% of the new feed today.` });
      }
      if (i.gradual.pct < 100) continue;
    }
    const eff = i.startsOn && i.startsOn > i.createdOn ? i.startsOn : i.createdOn;
    if (eff <= today && eff >= addDays(today, -CHANGE_DAYS)) {
      const since = sinceWord(eff, today);
      let text: string;
      if (i.was && i.was.product.toLowerCase() === i.product.toLowerCase() && i.was.amount != null && i.amount != null && i.was.amount !== i.amount) {
        const d = i.amount - i.was.amount;
        text = `NEW: ${qty(Math.abs(d))}${i.unit ? ` ${unitWord(d, i.unit)}` : ""} ${d < 0 ? "less" : "more"} ${what(i)} since ${since}`;
      } else if (i.was && i.was.product.toLowerCase() !== i.product.toLowerCase()) {
        text = `NEW: ${i.product} instead of ${i.was.product} since ${since}`;
      } else if (i.was && i.was.soaked !== i.soaked) {
        text = `NEW: ${i.product} is ${i.soaked ? "now soaked" : "no longer soaked"} since ${since}`;
      } else {
        text = `NEW: ${i.product}${i.amount != null ? ` (${qty(i.amount)}${i.unit ? ` ${unitWord(i.amount, i.unit)}` : ""})` : ""} added since ${since}`;
      }
      out.push({ planId: i.planId, tone: "new", since: eff, by: i.createdBy, text });
    }
    if (i.stopsOn && i.stopsOn < today && i.stopsOn >= addDays(today, -CHANGE_DAYS) && !replaced.has(i.id) && !i.gradual) {
      const since = addDays(i.stopsOn, 1);
      out.push({ planId: i.planId, tone: "stopped", since, by: null, text: `NEW: ${i.product} stopped since ${sinceWord(since, today)}` });
    }
  }
  return out.sort((a, b) => b.since.localeCompare(a.since));
}

/** The old item as an item that stops the day before the change (the "was" kept on the new one). */
export const wasOf = (i: { product: string; amount: number | null; unit: string | null; soaked: boolean }) => ({ product: i.product, amount: i.amount, unit: i.unit, soaked: i.soaked });

// ---- gradual feed change ---------------------------------------------------------------------
export type GradualRow = { role: "old" | "new"; kind: string; product: string; amount: number; unit: string | null; soaked: boolean; startsOn: string; stopsOn: string | null; step: number; pct: number };
export type GradualPlan = { steps: number; stepPct: number; fullNewOn: string; fullNewDay: number; rows: GradualRow[]; oldStopsOn: string };
export const GRADUAL_MIN = 7, GRADUAL_MAX = 10;

/**
 * Switch from one feed to another in equal steps, every other day (UMN: 20 to 25 percent every other day).
 * 7 or 8 days: four steps of 25 percent. 9 or 10 days: five steps of 20 percent. Day 1 of the switch is `start`.
 */
export function gradualPlan(o: {
  days: number; start: string; from: { kind: string; product: string; amount: number; unit: string | null; soaked?: boolean };
  to: { kind: string; product: string; amount: number; unit: string | null; soaked?: boolean };
}): GradualPlan {
  const days = Math.max(GRADUAL_MIN, Math.min(GRADUAL_MAX, Math.round(o.days)));
  const steps = Math.ceil(days / 2);
  const stepPct = Math.ceil(100 / steps);
  const rows: GradualRow[] = [];
  const r2 = (n: number) => Math.round(n * 100) / 100;
  for (let k = 1; k <= steps; k++) {
    const pct = Math.min(100, k * stepPct);
    const startsOn = addDays(o.start, 2 * (k - 1));
    const last = k === steps;
    const stopsOn = last ? null : addDays(startsOn, 1);
    const oldAmt = r2(o.from.amount * (100 - pct) / 100), newAmt = r2(o.to.amount * pct / 100);
    if (oldAmt > 0 && !last) rows.push({ role: "old", ...o.from, soaked: !!o.from.soaked, amount: oldAmt, startsOn, stopsOn, step: k, pct });
    if (newAmt > 0) rows.push({ role: "new", ...o.to, soaked: !!o.to.soaked, amount: newAmt, startsOn, stopsOn, step: k, pct });
  }
  const fullNewDay = 2 * (steps - 1) + 1;
  return { steps, stepPct, fullNewOn: addDays(o.start, 2 * (steps - 1)), fullNewDay, rows, oldStopsOn: addDays(o.start, -1) };
}

// ---- printable chart -----------------------------------------------------------------------
export type ChartLine = { time: string; items: string; soaked: boolean };
/** One feed line in words: "2 to 3 flakes Coastal hay (soaked)", with the mixing step in front when it has one. */
export const feedLineWords = (i: { amount: number | null; to?: number | null; unit: string | null; product: string; soaked: boolean; step?: number | null }) =>
  `${i.step ? `${i.step}. ` : ""}${i.amount != null ? `${qty(i.amount)}${i.to ? ` to ${qty(i.to)}` : ""}${i.unit ? ` ${unitWord(i.to ?? i.amount, i.unit)}` : ""} ` : ""}${i.product}${i.soaked ? " (soaked)" : ""}`;
