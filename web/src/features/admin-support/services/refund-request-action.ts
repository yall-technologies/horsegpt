"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { isUuid } from "../domain/member-look-words";
import { plainRefusal } from "../domain/plain-refusal";
import { parseDollars, refundRefusal } from "../domain/staff-people";
import { adminReason } from "./admin-reason";

/** Writes down a refund to be finished in Stripe. It moves no money, and the Stripe ids it returns stay on the server. */
export async function refundRequestAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const invoice = String(f.get("invoice") ?? "");
  const cents = parseDollars(String(f.get("amount") ?? ""));
  if (!isUuid(invoice)) return { error: "Reload the page and try again." };
  if (!cents) return { error: "Type the amount in dollars, like 25 or 25.50." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_request_refund", { p_invoice: invoice, p_amount_cents: cents, p_reason: r.reason });
  if (error) return { error: refundRefusal(error.message) ?? plainRefusal(error.message) };
  revalidatePath("/admin/members");
  return { done: "Asked. The money does not move until the Owner finishes it in Stripe." };
}
