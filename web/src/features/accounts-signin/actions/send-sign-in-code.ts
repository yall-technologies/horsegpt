"use server";
import { notifier } from "@core/notify/notifier";
import { supabaseServer } from "@core/supabase/server";
import { normalizePhone } from "../domain/phone";
import { phoneCountries } from "@core/phone/live";
import { phoneSignInOn } from "./phone-sign-in-on";
import { PhoneState, off, sendProblem } from "../domain/phone-actions-shared";

// Step 1 of sign-in: text a code. Never makes a new account (HorseGPT is invite-only), and the answer is the same
// whether or not the number has an account, so the form can't be used to find out who's a member.
export async function sendSignInCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  const country = String(f.get("country") ?? "US");
  const typed = String(f.get("phone") ?? "");
  const n = normalizePhone(typed, country, await phoneCountries());
  if (!n.ok) return { error: n.error, field: "phone", fields: { phone: typed, country } };
  const sb = await supabaseServer();
  const { error } = await notifier().text.send({ why: "sign_in", phone: n.e164, by: sb });
  if (error && !/signup|not allowed|not found|user/i.test(`${error.code ?? ""} ${error.message}`)) {
    return { error: sendProblem(error), field: "phone", fields: { phone: typed, country } };
  }
  return { sent: n.e164, sentAt: Date.now(), fields: { phone: typed, country } };
}
