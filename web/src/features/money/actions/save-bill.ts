"use server";
import { WORDS } from "../config/money-limits";
import { centsIn, dayIn, idIn, idsIn, oneOf, text, type Result } from "../domain/form";
import { REMIND_MAX_DAYS, REPEAT_KEYS } from "../domain/money-plan";
import { runSave } from "../services/run-save";

/** Add a bill to pay, or change one that is still open. */
export async function saveBillAction(f: FormData): Promise<Result> {
  const payee = text(f, "payee");
  const cents = centsIn(f, "amount");
  const due = dayIn(f, "due");
  const repeats = oneOf(f, "repeats", REPEAT_KEYS);
  const until = dayIn(f, "until");
  const remind = text(f, "remind", WORDS.amount);
  if (!payee) return { ok: false, message: "Say who the bill is from." };
  if (!cents) return { ok: false, message: "Put the amount in dollars, like 450 or 450.50." };
  if (!due) return { ok: false, message: "Pick the day it is due." };
  if (!repeats) return { ok: false, message: "Pick how often it repeats." };
  if (until && until < due) return { ok: false, message: "The last day can't be before the due day." };
  if (remind && !(/^\d+$/.test(remind) && Number(remind) <= REMIND_MAX_DAYS)) return { ok: false, message: "The reminder days have to be a whole number from 0 to 30." };
  const id = idIn(f, "id");
  return runSave("save bill", async (sb) => {
    const { error } = await sb.rpc("money_bill_save", { p_id: id, p: {
      barn_id: idIn(f, "barn") ?? "", payee, category_id: idIn(f, "category") ?? "", amount_cents: cents, due_on: due, repeats,
      repeat_until: repeats === "none" ? "" : until ?? "", remind_days: remind ? Number(remind) : null, autopay: f.get("autopay") === "on",
      notes: text(f, "notes", WORDS.notes), horses: idsIn(f, "horse"),
    } });
    return { error, message: "Saved the bill." };
  });
}
