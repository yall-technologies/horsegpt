"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { centsOf } from "../domain/cash-money";
import { cashError } from "../domain/cash-words";
import type { CashState } from "../domain/cash-types";

/** Asks one person, or everyone on a split (then "total" is on the form). The form's own key makes a second tap ask nobody twice. */
export async function askForCash(_: CashState, form: FormData): Promise<CashState> {
  const handles = form.getAll("handle").map(String);
  const amounts = form.getAll("amount").map((a) => centsOf(String(a)));
  const total = form.has("total") ? centsOf(String(form.get("total"))) : null;
  if (handles.length === 0) return { error: cashError("HG_NO_PEOPLE") };
  if (amounts.includes(null) || amounts.length !== handles.length || (form.has("total") && total === null)) return { error: cashError("HG_BAD_AMOUNT") };
  const { error } = await (await supabaseServer()).rpc("cash_ask", {
    p_people: handles.map((handle, i) => ({ handle, cents: amounts[i] })), p_total: total,
    p_note: String(form.get("note") ?? ""), p_key: String(form.get("key") ?? ""),
  });
  if (error) return { error: cashError(error.message) };
  revalidatePath("/wallet");
  return { done: handles.length === 1 ? "Your request was sent." : `${handles.length} requests were sent.` };
}
