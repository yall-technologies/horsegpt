"use server";
import { runSave } from "@features/money/server";
import { id as idIn, type FormResult } from "@core/forms/read";

/** Removes a policy and its claims. */
export async function policyDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That policy is gone. Reload the page." };
  return runSave("money policy drop", async (sb) => {
    const { error } = await sb.rpc("money_policy_drop", { p_id: id });
    return { error, message: "Removed." };
  });
}
