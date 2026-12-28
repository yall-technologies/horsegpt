import "server-only";
import type { Loaded } from "@core/data/db";
import { itemDate, itemState, logWhat, type ItemState } from "../domain/plan-progress";
import { itemTitle } from "../domain/plan-items";
import { listCheckIns } from "./checkins";
import { loadPlanLists } from "./plan-lists";
import { listPlans } from "./plans";
import type { TrainingLog } from "./rides";

export type PlannedToday = { planId: string; plan: string; animalId: string | null; week: number; item: number; title: string; minutes: number; state: ItemState };

/** What my running plans have for today, with what is done already. logs: my log, which must cover today. */
export async function plannedToday(today: string, logs: readonly TrainingLog[]): Promise<Loaded<PlannedToday>> {
  const plans = await listPlans();
  const due = plans.rows.filter((p) => p.active && p.starts_on <= today).flatMap((plan) =>
    Array.from({ length: plan.weeks }, (_, w) => w + 1).flatMap((week) =>
      plan.items.flatMap((it, item) => (itemDate(plan.starts_on, week, it.day) === today ? [{ plan, week, item, it }] : []))));
  if (!due.length) return { rows: [], failed: plans.failed };
  const ids = [...new Set(due.map((d) => d.plan.id))];
  const [lists, ...checks] = await Promise.all([loadPlanLists(true), ...ids.map((id) => listCheckIns(id))]);
  const rows = due.map(({ plan, week, item, it }) => {
    const title = itemTitle(it, lists.exercises, lists.sessions);
    const state = itemState(checks[ids.indexOf(plan.id)]?.rows ?? [], logs, week, item, today, logWhat(title, plan.title));
    return { planId: plan.id, plan: plan.title, animalId: plan.animal_id, week, item, title, minutes: it.minutes, state };
  });
  return { rows, failed: plans.failed || lists.failed || checks.some((c) => c.failed) };
}
