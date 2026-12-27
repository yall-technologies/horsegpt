"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";

/** Takes back the last payment marked, with its cost in Money. */
export async function loanUnpayAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That payment is gone. Reload the page.");
  return runSave("loan unpay", async (sb) => {
    const { error } = await sb.rpc("fund_loan_unpay", { p_payment: id });
    return { error, message: "Taken back." };
  });
}
