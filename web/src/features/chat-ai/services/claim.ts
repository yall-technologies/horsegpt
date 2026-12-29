import "server-only";
import { db } from "@core/data/db";

/** Takes a waiting card for one tap. Of two taps at the same moment only one gets it, so nothing is saved twice. */
export async function claim(id: string): Promise<boolean> {
  const { sb } = await db();
  const { data, error } = await sb.from("agent_actions").update({ decided_at: new Date().toISOString() })
    .eq("id", id).eq("status", "pending").is("decided_at", null).select("id");
  if (error) console.error("[agent] claim:", error.message);
  return Boolean(data?.length);
}
