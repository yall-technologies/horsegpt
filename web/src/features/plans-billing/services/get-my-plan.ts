import "server-only";
import { PLAN_KEYS, type PlanKey } from "../domain/my-plan";
import { getMyPlanRow } from "./get-my-plan-row";

// The member's plan key. No row (or an unknown slug) means Free.
export async function getMyPlan(): Promise<PlanKey> {
  const v = (await getMyPlanRow())?.plan_slug;
  return PLAN_KEYS.find((k) => k === v) ?? "free";
}
