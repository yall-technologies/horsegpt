"use server";
import { runSave } from "@features/money/server";
import { day, id as idIn, maybe, say, type FormResult } from "@core/forms/read";
import { PAID_HOW_KEYS } from "@features/money";

/** Marks a payment made: its interest goes in Money as a cost and the rest comes off the loan. No money moves. */
export async function loanPayAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id"), on = day(f, "day");
  if (!id) return say(false, "That payment is gone. Reload the page.");
  if (!on) return say(false, "Pick the day you paid.");
  return runSave("loan pay", async (sb) => {
    const { error } = await sb.rpc("fund_loan_pay", { p_payment: id, p_paid_on: on, p_paid_how: maybe(f, "paid_how", PAID_HOW_KEYS) });
    return { error, message: "Marked paid." };
  });
}
