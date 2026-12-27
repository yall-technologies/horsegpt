"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";

/** Removes one application and its list of papers. */
export async function applicationDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That application is gone. Reload the page.");
  return runSave("application drop", async (sb) => {
    const { error } = await sb.rpc("fund_application_drop", { p_id: id });
    return { error, message: "Removed." };
  });
}
