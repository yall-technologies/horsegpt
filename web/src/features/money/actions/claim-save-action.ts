"use server";
import { runSave } from "../services/run-save";
import { centsIn, dayIn, idIn, oneOf, text, type Result } from "../domain/form";
import { CLAIM_KEYS, POLICY_LIMITS } from "../domain/policy";

/** Adds a claim on a policy or changes one. */
export async function claimSaveAction(f: FormData): Promise<Result> {
  const day = dayIn(f, "day");
  const what = text(f, "what", POLICY_LIMITS.claim);
  const status = oneOf(f, "status", CLAIM_KEYS);
  const asked = text(f, "asked") ? centsIn(f, "asked") : undefined;
  const paid = text(f, "paid") ? centsIn(f, "paid") : undefined;
  if (!day) return { ok: false, message: "Pick the day it happened." };
  if (!what) return { ok: false, message: "Say what happened." };
  if (!status) return { ok: false, message: "Pick where the claim stands." };
  if (asked === null || paid === null) return { ok: false, message: "Type each amount as dollars, like 500 or 500.50." };
  const row = { happened_on: day, what, status, asked_cents: asked ?? null, paid_cents: paid ?? null };
  const id = idIn(f, "id");
  const policy = idIn(f, "policy");
  if (!id && !policy) return { ok: false, message: "That policy is gone. Reload the page." };
  return runSave("claim save", async (sb, userId) => {
    if (id) {
      const { data, error } = await sb.from("money_claims").update(row).eq("id", id).select("id");
      return { error: error ?? (data?.length ? null : { message: "HG_NOT_FOUND: that claim is gone" }), message: "Saved." };
    }
    const { error } = await sb.from("money_claims").insert({ ...row, created_by: userId, policy_id: policy });
    return { error, message: "Added." };
  });
}
