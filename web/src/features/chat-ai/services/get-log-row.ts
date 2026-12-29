import "server-only";
import { db } from "@core/data/db";
import { COLS, type LogRow } from "../domain/agent-engine-shared";

export async function getLogRow(id: string): Promise<LogRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb } = await db();
  const { data } = await sb.from("agent_actions").select(COLS).eq("id", id).maybeSingle();
  return (data as LogRow | null) ?? null;
}
