import { addDays, isYmd } from "../../../../lib/care-dates.ts";

// A course whose amount changes partway: a taper, or a loading dose first. Pure, unit-tested in tests/unit/horse-health-medicine.test.mjs.
export type Stage = { dose: number | null; doses: number; everyHours: number };
export type Slot = { date: string; time: string };
const HOURS_IN_DAY = 24, MINUTES_IN_HOUR = 60, TWO = 2;
export const DOSES_MAX = 1000, EVERY_MAX = 720;

/** The day and time a run of doses is over and the next would begin. Counted on the barn's clock, so 7 in the morning stays 7. */
export function slotAfter(at: Slot, s: Pick<Stage, "doses" | "everyHours">): Slot {
  const [h = 0, m = 0] = at.time.split(":").map(Number);
  const hours = h + s.doses * s.everyHours, pad = (n: number) => String(n).padStart(TWO, "0");
  return { date: addDays(at.date, Math.floor(hours / HOURS_IN_DAY)), time: `${pad(hours % HOURS_IN_DAY)}:${pad(m % MINUTES_IN_HOUR)}` };
}

/** When each stage starts: the first where asked, each next one right after the last dose before it. */
export function stageStarts(first: Slot, stages: Stage[]): Slot[] {
  let at = first;
  return stages.map((s) => { const start = at; at = slotAfter(at, s); return start; });
}

/** The stages typed on the form, or what is wrong with them. Stage 1 is the plan's own boxes. */
export function readStages(f: { get: (k: string) => unknown; getAll: (k: string) => unknown[] }): Stage[] | string {
  const doses = f.getAll("doses"), every = f.getAll("every"), amounts = f.getAll("dose");
  const out: Stage[] = [];
  for (const [i, d] of doses.entries()) {
    const count = Math.floor(Number(d)), hours = Math.round(Number(every[i])), typed = String(amounts[i] ?? "").trim().replace(",", ".");
    if (!(count >= 1 && count <= DOSES_MAX)) return `Give between 1 and ${DOSES_MAX} doses.`;
    if (!(hours >= 1 && hours <= EVERY_MAX)) return `Pick how many hours apart the doses are (1 to ${EVERY_MAX}).`;
    if (typed && !(Number(typed) > 0)) return "The amount per dose should be more than 0.";
    out.push({ dose: typed ? Number(typed) : null, doses: count, everyHours: hours });
  }
  return out.length ? out : "Say how many doses.";
}
export const isSlot = (s: Slot) => isYmd(s.date) && /^\d{2}:\d{2}$/.test(s.time);
