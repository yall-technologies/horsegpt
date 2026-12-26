import type { Supply } from "./supply";

// A medicine plan as the screens show it. Built in services/plan-views.ts.
export type DoseView = { originalAt: string; label: string; status: "open" | "done" | "skipped"; no: number; missed: boolean; by: string | null; givenAt: string | null; note: string | null };

export type PlanView = {
  id: string; horseId: string; horseName: string; drug: string; how: string; everyHours: number; eventId: string | null; notes: string | null; dose: number | null; unit: string | null;
  doses: DoseView[]; total: number; given: number; missed: number; finished: boolean; next: { no: number; label: string }[];
  clearance: { message: string; clear: boolean; daysLeft: number }; stockName: string | null;
  /** Which step of a course whose amount changes, such as 2 of 3. */
  step: { no: number; of: number } | null;
  /** Doses on hand for the rest of the course, when somebody counted them. */
  supply: Supply | null;
  /** The plan that carries the count, and the doses of the whole course given so far. */
  count: { planId: string; given: number };
};
