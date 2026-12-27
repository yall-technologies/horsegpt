"use server";
import { cents, day, id, LOST, num, pick, say, text, ticked, typedButBad, words, type FormResult } from "@core/forms/read";
import { ACCOUNT_BATCH, FIELD } from "../config/limits";
import { after, change } from "../data/call";
import { accountRows } from "../data/store";

const HOW = ["cash", "check", "card", "other"] as const;
const MONEY = "Type how much in dollars, like 125.50.";

export async function saveAccount(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), limit = cents(f, "limit"), terms = num(f, "terms"), until = day(f, "exempt_until");
  if (!shop) return say(false, LOST);
  if (typedButBad(f, "limit", limit) || typedButBad(f, "terms", terms) || typedButBad(f, "exempt_until", until)) return say(false, "Check the limit, the days to pay and the date.");
  const p = {
    name: text(f, "name", FIELD.line), member_id: id(f, "member"), email: words(f, "email", FIELD.line), phone: words(f, "phone", FIELD.short), address: words(f, "address", FIELD.address),
    limit_cents: limit, terms_days: terms, exempt_reason: words(f, "exempt_reason", FIELD.line), exempt_form: words(f, "exempt_form", FIELD.line), exempt_until: until, note: words(f, "note", FIELD.note), closed: ticked(f, "closed"),
  };
  return after(await change("store_account_save", { p_shop: shop, p_account: id(f, "account"), p }), "Account saved.");
}
/** Money they paid, or a credit the store gives. Nothing here moves money: it writes down what happened. */
export async function payAccount(_: FormResult, f: FormData): Promise<FormResult> {
  const account = id(f, "account"), much = cents(f, "amount"), credit = text(f, "kind") === "credit";
  if (!account) return say(false, LOST);
  if (!much) return say(false, MONEY);
  const r = await change("store_account_pay", { p_account: account, p_kind: credit ? "credit" : "payment", p_cents: much, p_how: credit ? null : pick(f, "how", HOW), p_what: words(f, "what", FIELD.line) });
  return after(r, credit ? "Credit written down." : "Payment written down.");
}
export async function undoEntry(_: FormResult, f: FormData): Promise<FormResult> {
  const entry = id(f, "entry");
  return entry ? after(await change("store_entry_undo", { p_entry: entry }), "Taken back.") : say(false, LOST);
}
export async function sendStatement(_: FormResult, f: FormData): Promise<FormResult> {
  const account = id(f, "account");
  return account ? after(await change("store_statement_make", { p_account: account }), "Statement made. You'll find it below and in Money.") : say(false, LOST);
}
/** A statement for every account with something new on it. One that can't go out never stops the rest. */
export async function sendAllStatements(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop");
  if (!shop) return say(false, LOST);
  const all = await accountRows(shop);
  if (all.failed) return say(false, "The accounts didn't load. Nothing was sent. Try again.");
  const due = all.rows.filter((a) => Number(a.not_billed_cents) > 0).slice(0, ACCOUNT_BATCH);
  if (!due.length) return say(false, "There's nothing new to bill.");
  let sent = 0, why = "";
  for (const a of due) {
    const r = await change("store_statement_make", { p_account: a.id });
    if (r.ok) sent += 1;
    else why ||= `${a.name}: ${r.error}`;
  }
  const done = after({ ok: true, id: null }, `Statements made: ${sent}.`);
  return why ? say(false, `Statements made: ${sent} of ${due.length}. ${why}`) : done;
}
