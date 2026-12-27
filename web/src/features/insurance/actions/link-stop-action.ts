"use server";
import { runSave } from "@features/money/server";
import { id as idIn, type FormResult } from "@core/forms/read";

/** Ends a packet's private link at once. */
export async function linkStopAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That claim is gone. Reload the page." };
  return runSave("cover link stop", async (sb) => {
    const { error } = await sb.rpc("cover_link_stop", { p_claim: id });
    return { error, message: "The link no longer works." };
  });
}
