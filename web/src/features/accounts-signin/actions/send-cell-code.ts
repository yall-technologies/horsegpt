"use server";
import { notifier } from "@core/notify/notifier";
import { getMe, supabaseServer } from "@core/supabase/server";
import { normalizePhone } from "../domain/phone";
import { phoneCountries } from "@core/phone/live";
import { CellState, off } from "../domain/cell-actions-shared";
import { phoneSignInOn } from "./phone-sign-in-on";

export async function sendCellCode(_: CellState, f: FormData): Promise<CellState> {
  if (!(await phoneSignInOn())) return off();
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const country = String(f.get("country") ?? "US");
  const typed = String(f.get("phone") ?? "");
  const n = normalizePhone(typed, country, await phoneCountries());
  if (!n.ok) return { error: n.error, field: "phone", fields: { phone: typed, country } };
  const sb = await supabaseServer();
  const { error } = await notifier().text.send({ why: "new_number", phone: n.e164, by: sb });
  if (error) {
    const m = `${error.code ?? ""} ${error.message}`;
    if (/already|exists|registered|taken|HG_PHONE_TAKEN|duplicate/i.test(m)) return { error: "That number already has an account.", field: "phone", fields: { phone: typed, country } };
    if (error.status === 429 || /rate|too many|seconds/i.test(m)) return { error: "We sent a lot of codes just now. Wait a minute, then try again.", field: "phone", fields: { phone: typed, country } };
    return { error: "The code didn't send. Check the number and your signal, then try again.", field: "phone", fields: { phone: typed, country } };
  }
  return { sent: n.e164, sentAt: Date.now(), fields: { phone: typed, country } };
}
