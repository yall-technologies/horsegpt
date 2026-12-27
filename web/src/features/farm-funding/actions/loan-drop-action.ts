"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";

/** Removes a loan and its payment dates. What was already paid stays in Money. */
export async function loanDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That loan is gone. Reload the page.");
  return runSave("loan drop", async (sb) => {
    const { error } = await sb.rpc("fund_loan_drop", { p_id: id });
    return { error, message: "Removed." };
  });
}
