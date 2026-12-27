"use server";
import { cents, id, LOST, pick, say, text, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

const HOW = ["cash", "check", "card", "other"] as const;
const MONEY = "Type how much in dollars, like 125.50.";

/** Money they paid, or a credit the store gives. Nothing here moves money: it writes down what happened. */
export async function payAccount(_: FormResult, f: FormData): Promise<FormResult> {
  const account = id(f, "account"), much = cents(f, "amount"), credit = text(f, "kind") === "credit";
  if (!account) return say(false, LOST);
  if (!much) return say(false, MONEY);
  const r = await change("store_account_pay", { p_account: account, p_kind: credit ? "credit" : "payment", p_cents: much, p_how: credit ? null : pick(f, "how", HOW), p_what: words(f, "what", FIELD.line) });
  return after(r, credit ? "Credit written down." : "Payment written down.");
}
