"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import type { CashState } from "../domain/cash-types";
import { cashPartner } from "../services/cash-partner";
import { moveMoney } from "../services/move-money";

/** Staff: asks the payment company again about a payment that never got an answer. The same payment can't be paid twice. */
export async function retryPayment(_: CashState, form: FormData): Promise<CashState> {
  if (!(await getMe())?.isAdmin) return { error: "Only staff can do that." };
  const partner = cashPartner();
  if (!partner) return { error: "No payment company is connected, so there is nobody to ask." };
  const said = await moveMoney(partner, String(form.get("transfer") ?? ""));
  revalidatePath("/admin/cash");
  return { done: { released: "It went through.", failed: "It was turned down. The member was told.", pending: "Still no answer. Try again later." }[said] };
}
