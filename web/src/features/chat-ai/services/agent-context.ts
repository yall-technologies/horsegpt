import "server-only";
import { db } from "@core/data/db";
import type { AgeGroup, Quota } from "../domain/agent-policy";

export async function agentContext(): Promise<{ age: AgeGroup; quota: Quota } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.rpc("agent_context");
  const row = (Array.isArray(data) ? data[0] : data) as { age_group: AgeGroup; daily_limit: number; used_today: number } | null;
  if (error || !row) {
    console.error("[agent] agent_context:", error?.message);
    return null;
  }
  return { age: row.age_group, quota: { dailyLimit: row.daily_limit, usedToday: row.used_today } };
}
