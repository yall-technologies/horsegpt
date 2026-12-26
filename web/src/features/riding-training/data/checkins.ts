import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import type { CheckIn, CheckStatus } from "../domain/plan-progress";

// Table plan_checkins: one planned session, done or skipped, week by week.
const MOST = 3120; // 52 weeks of 60 items

export async function listCheckIns(planId: string): Promise<Loaded<CheckIn>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("plan_checkins").select("week,item,status,log_id").eq("plan_id", planId).limit(MOST);
  return loaded((data ?? []) as CheckIn[], error, "listCheckIns");
}

export async function saveCheckIn(c: { planId: string; week: number; item: number; status: CheckStatus; logId: string | null; note: string | null; onDate: string }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("plan_checkins").upsert(
    { user_id: userId, plan_id: c.planId, week: c.week, item: c.item, status: c.status, log_id: c.logId, note: c.note, on_date: c.onDate },
    { onConflict: "plan_id,week,item" });
  return error ? savedError(error, "saveCheckIn") : { ok: true, id: c.planId };
}

export async function removeCheckIn(planId: string, week: number, item: number): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("plan_checkins").delete().eq("plan_id", planId).eq("week", week).eq("item", item).eq("user_id", userId);
  return error ? savedError(error, "removeCheckIn") : { ok: true, id: planId };
}
