"use server";
import { runSave } from "@features/money/server";
import { id as idIn, type FormResult } from "@core/forms/read";

/** Removes one claim and its packet. */
export async function claimDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That claim is gone. Reload the page." };
  return runSave("claim drop", async (sb) => {
    const { data, error } = await sb.from("money_claims").delete().eq("id", id).select("id");
    return { error: error ?? (data?.length ? null : { message: "HG_NOT_FOUND: that claim is gone" }), message: "Removed." };
  });
}
