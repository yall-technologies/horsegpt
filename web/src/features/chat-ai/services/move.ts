import "server-only";
import { db } from "@core/data/db";
import type { LogRow } from "../domain/agent-engine-shared";

export async function move(id: string, to: LogRow["status"], patch: Partial<LogRow> = {}) {
  const { sb } = await db();
  const stamp = to === "undone" ? { undone_at: new Date().toISOString() } : { decided_at: new Date().toISOString() };
  const write = () => sb.from("agent_actions").update({ status: to, ...stamp, ...patch }).eq("id", id);
  // Tried twice: a card that misses this write would still ask for a tap. The same change landing twice alters nothing.
  let { error } = await write();
  if (error) ({ error } = await write());
  if (error) console.error("[agent] move:", error.message);
  return !error;
}
