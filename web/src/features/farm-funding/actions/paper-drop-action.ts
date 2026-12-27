"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";

/** Takes one paper off the list. */
export async function paperDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That paper is gone. Reload the page.");
  return runSave("paper drop", async (sb) => {
    const { error } = await sb.rpc("fund_paper_drop", { p_id: id });
    return { error, message: "Removed." };
  });
}
