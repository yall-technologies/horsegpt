"use server";
import { runSave } from "@features/money/server";
import { cents, day as dayIn, id as idIn, pick, typedButBad, words, type FormResult } from "@core/forms/read";
import { CLAIM_KEYS } from "../domain/policy";
import { BOXES } from "../config/cover-limits";

/** Adds a claim on a policy or changes one. */
export async function claimSaveAction(f: FormData): Promise<FormResult> {
  const day = dayIn(f, "day"), what = words(f, "what", BOXES.claim), status = pick(f, "status", CLAIM_KEYS), asked = cents(f, "asked"), paid = cents(f, "paid");
  if (!day) return { ok: false, message: "Pick the day it happened." };
  if (!what) return { ok: false, message: "Say what happened." };
  if (!status) return { ok: false, message: "Pick where the claim stands." };
  if (typedButBad(f, "asked", asked) || typedButBad(f, "paid", paid)) return { ok: false, message: "Type each amount as dollars, like 500 or 500.50." };
  const row = { happened_on: day, what, status, asked_cents: asked, paid_cents: paid, claim_no: words(f, "claim_no", BOXES.number) };
  const id = idIn(f, "id"), policy = idIn(f, "policy");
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
