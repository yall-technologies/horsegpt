"use server";
import { runSave } from "../services/run-save";
import { idIn, type Result } from "../domain/form";

/** Removes a policy and its claims. */
export async function policyDropAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That policy is gone. Reload the page." };
  return runSave("policy drop", async (sb) => {
    const { error } = await sb.rpc("money_policy_drop", { p_id: id });
    return { error, message: "Removed." };
  });
}
