"use server";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { ACCOUNT_BATCH } from "../config/limits";
import { after, change } from "../data/call";
import { accountRows } from "../data/store";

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
