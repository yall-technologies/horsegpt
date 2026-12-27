"use server";
import { runSave } from "@features/money/server";
import { id as idIn, type FormResult } from "@core/forms/read";

/** One notice to the agent on the policy. The clock keeps running. */
export async function agentTellAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That clock is gone. Reload the page." };
  return runSave("cover agent tell", async (sb) => {
    const { error } = await sb.rpc("cover_agent_tell", { p_id: id });
    return { error, message: "Sent to your agent. Call the insurer too." };
  });
}
