"use server";
import { runSave } from "@features/money/server";
import { cents, day, id as idIn, num, pick, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/limits";
import { EVERY_KEYS } from "../domain/loan";

/** Saves a loan and works out its payments from what is owed today. A change also sends what was owed when the form opened. A loan that is paid off only changes its words. */
export async function loanSaveAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id"), name = words(f, "name", BOXES.name), lender = words(f, "lender", BOXES.name), notes = words(f, "notes", BOXES.notes);
  if (!name) return say(false, "Give the loan a name.");
  const send = (row: Record<string, unknown>) => runSave("loan save", async (sb) => {
    const { error } = await sb.rpc("fund_loan_save", { p_id: id, p: { name, lender, notes, ...row } });
    return { error, message: "Saved." };
  });
  if (id && text(f, "paid_off")) return send({ owed_cents: 0 });
  const owed = cents(f, "owed"), rate = num(f, "rate"), every = pick(f, "every", EVERY_KEYS), payments = whole(f, "payments"), next = day(f, "next"), payment = cents(f, "payment"), debt = text(f, "asset");
  if (!owed) return say(false, "Type what is still owed, like 12000.");
  if (typedButBad(f, "rate", rate)) return say(false, "Type the interest as a number, like 5.5.");
  if (!every || !payments || !next) return say(false, "Pick how often you pay, how many payments are left and the day of the next one.");
  if (typedButBad(f, "payment", payment)) return say(false, "Type the payment as dollars, like 500 or 500.50.");
  return send({ barn_id: idIn(f, "barn"), owed_cents: owed, owed_was: whole(f, "owed_was"), rate_pct: rate ?? 0, every, payments, next_on: next, payment_cents: payment, asset: debt === "new" ? debt : idIn(f, "asset"), application_id: idIn(f, "application") });
}
