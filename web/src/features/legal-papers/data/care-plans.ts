import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { CarePlan } from "../domain/care-plan";

/** Plans the member wrote, then the ones shared with them. */
export async function carePlans(only: string | null = null): Promise<Loaded<CarePlan>> {
  const { sb, userId } = await db();
  if (!userId) return { state: "ok", rows: [] };
  return loadRows<CarePlan>(sb.rpc("care_plans_mine", { p_plan: only }));
}
