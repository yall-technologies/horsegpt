"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { centsOf } from "../domain/cash-money";
import { cashError } from "../domain/cash-words";
import type { CashState } from "../domain/cash-types";
import { cashPartner } from "../services/cash-partner";
import { moveMoney } from "../services/move-money";

const SAID = {
  released: { done: "Sent." },
  pending: { done: "On its way. It shows in your history as soon as it's done." },
  failed: { error: "It didn't go through. No money left your wallet." },
} as const;

/** Pays a person, or answers their request (then only the request is needed: the amount is theirs, not the form's). */
export async function sendCash(_: CashState, form: FormData): Promise<CashState> {
  const partner = cashPartner();
  if (!partner) return { error: cashError("HG_MONEY_OFF") };
  const request = String(form.get("request") ?? "") || null;
  const cents = request ? null : centsOf(String(form.get("amount") ?? ""));
  if (!request && cents === null) return { error: cashError("HG_BAD_AMOUNT") };
  const { data, error } = await (await supabaseServer()).rpc("cash_send", {
    p_handle: String(form.get("handle") ?? "") || null, p_cents: cents, p_note: String(form.get("note") ?? ""), p_request: request, p_key: String(form.get("key") ?? ""),
  });
  if (error) return { error: cashError(error.message) };
  const said = await moveMoney(partner, data as string);
  revalidatePath("/wallet");
  return SAID[said];
}
