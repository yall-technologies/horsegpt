import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import type { PlanItem } from "../domain/plan-items";

// Plans other riders share. The database leaves out blocked and closed members.
export type SharedPlan = { id: string; title: string; about: string | null; subject: "horse" | "rider"; weeks: number; sessions: number; author_name: string | null; copies: number; mine: boolean; i_copied: boolean; items: PlanItem[] };

export async function sharedPlans(q: string): Promise<Loaded<SharedPlan>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("public_plan_list", { p_q: q || null });
  return loaded((data ?? []) as SharedPlan[], error, "public_plan_list");
}

export async function setPlanShared(id: string, shared: boolean, about: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_plans").update({ is_public: shared, about }).eq("id", id).eq("user_id", userId).select("id");
  if (error) return savedError(error, "setPlanShared");
  return data?.length ? { ok: true, id } : { ok: false, error: "That plan isn't yours to share." };
}

/** My own copy of a shared plan, for a horse or (no horse) for me, starting today. */
export async function copyPlan(planId: string, animalId: string | null, startsOn: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc("plan_copy", { p_plan: planId, p_animal: animalId });
  if (error?.message.includes("HG_NOT_FOUND")) return { ok: false, error: "That plan isn't shared any more." };
  if (error || !data) return savedError(error, "plan_copy");
  const id = data as string;
  const set = await sb.from("training_plans").update({ starts_on: startsOn, subject: animalId ? "horse" : "rider" }).eq("id", id).eq("user_id", userId);
  return set.error ? savedError(set.error, "plan_copy start") : { ok: true, id };
}
