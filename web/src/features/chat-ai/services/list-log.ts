import "server-only";
import { db } from "@core/data/db";
import { COLS, type LogRow } from "../domain/agent-engine-shared";

export async function listLog(limit = 100): Promise<{ rows: LogRow[]; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("agent_actions").select(COLS).order("created_at", { ascending: false }).limit(limit);
  if (error) console.error("[agent] listLog:", error.message);
  return { rows: (data ?? []) as LogRow[], failed: !!error };
}
