import "server-only";
import { db } from "@core/data/db";
import { WORKING, type LogRow, type Outcome } from "../domain/agent-engine-shared";

const NOT_TAKEN = "That didn't go through. Nothing was saved. Check your signal and try again.";

/** Takes a waiting card for one tap, and says why when it can't. Of two taps at the same moment only one gets it, so nothing is saved twice. */
export async function claim(id: string, change: Partial<Pick<LogRow, "status">> = {}): Promise<Outcome | null> {
  const { sb } = await db();
  const { data, error } = await sb.from("agent_actions").update({ decided_at: new Date().toISOString(), ...change })
    .eq("id", id).eq("status", "pending").is("decided_at", null).select("id");
  if (error) console.error("[agent] claim:", error.message);
  if (error) return { ok: false, message: NOT_TAKEN };
  return data?.length ? null : { ok: false, message: WORKING };
}
