"use server";
import { runSave } from "@features/money/server";
import { id as idIn, type FormResult } from "@core/forms/read";

/** The member is done with a request. */
export async function quoteCloseAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That request is gone. Reload the page." };
  return runSave("cover quote close", async (sb) => {
    const { error } = await sb.rpc("cover_quote_close", { p_id: id });
    return { error, message: "Closed." };
  });
}
