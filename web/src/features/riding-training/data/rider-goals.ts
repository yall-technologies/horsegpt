import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { rideList } from "./lists";
import { suggestType, whereFor } from "../domain/goal-type";
import type { GoalKind } from "../domain/ride-core";
import { num } from "./rides";

// My goals (table rider_goals). Progress is worked out from training_logs.

export type Goal = {
  id: string; animal_id: string | null; kind: GoalKind; title: string; target: number | null; starts_on: string;
  ends_on: string | null; done_at: string | null; created_at: string;
  /** The app the goal belongs to; null means riding. */
  owner_app: string | null; subject: string | null; goal_type: string | null;
};
export async function listGoals(): Promise<Loaded<Goal>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("rider_goals").select("id,animal_id,kind,title,target,starts_on,ends_on,done_at,created_at,owner_app,subject,goal_type")
    .eq("user_id", userId).order("done_at", { ascending: true, nullsFirst: true }).order("created_at", { ascending: false }).limit(200);
  const out = loaded((data ?? []) as Goal[], error, "listGoals");
  return { rows: out.rows.map((g) => ({ ...g, target: num(g.target) })), failed: out.failed };
}
/** Without an ownerApp (a goal the chat sets) the title decides which app and who it is for, as on the Goals page. */
export async function addGoal(g: { animalId: string | null; kind: GoalKind; title: string; target: number | null; startsOn: string; endsOn: string | null;
  ownerApp?: string; subject?: string; goalType?: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const type = g.ownerApp ? null : suggestType(g.title, (await rideList("goal_type")).rows);
  const where = g.ownerApp ? { app: g.ownerApp, subject: g.subject ?? null } : whereFor(type);
  const { data, error } = await sb.from("rider_goals").insert({
    user_id: userId, animal_id: g.animalId, kind: g.kind, title: g.title, target: g.target, starts_on: g.startsOn, ends_on: g.endsOn,
    owner_app: where.app, subject: where.subject, goal_type: g.goalType ?? type?.key ?? null,
  }).select("id").single();
  if (error || !data) return savedError(error, "addGoal");
  return { ok: true, id: (data as { id: string }).id };
}
export async function setGoalDone(id: string, done: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("rider_goals").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "setGoalDone");
  return { ok: true, id };
}
export async function deleteGoal(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("rider_goals").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteGoal");
  return { ok: true, id };
}
