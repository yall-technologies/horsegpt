"use server";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { centsIn, dayIn, idIn, oneOf, type Result } from "../domain/form";
import { PAID_HOW_KEYS } from "../domain/line";
import { runSave } from "../services/run-save";

/** Mark a bill paid: the database writes the cost in the books and makes the next one when it repeats. No money moves. */
export async function payBillAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  const day = dayIn(f, "paid_on");
  const cents = centsIn(f, "amount");
  const how = oneOf(f, "how", PAID_HOW_KEYS);
  if (!id) return { ok: false, message: "That bill is gone. Reload the page." };
  if (!day || day > addDays(todayIn(await getTz()), 1)) return { ok: false, message: "Pick the day you paid. It can't be in the future." };
  if (!cents) return { ok: false, message: "Put the amount you paid in dollars." };
  if (!how) return { ok: false, message: "Pick how you paid." };
  return runSave("pay bill", async (sb) => {
    const { error } = await sb.rpc("money_bill_done", { p_id: id, p_paid: true, p_paid_on: day, p_amount_cents: cents, p_paid_how: how });
    return { error, message: "Marked paid. The cost is in your books." };
  });
}
