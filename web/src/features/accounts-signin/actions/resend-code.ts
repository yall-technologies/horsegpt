"use server";
import { notifier } from "@core/notify/notifier";
import { supabaseServer } from "@core/supabase/server";
import { countryOfNumber, isE164 } from "../domain/phone";
import { phoneCountries } from "@core/phone/live";
import { phoneSignInOn } from "./phone-sign-in-on";
import { PhoneState, off, sendProblem } from "../domain/phone-actions-shared";

// "Send a new code" on the code screen. Sign-in sends a fresh sign-in code; sign-up re-sends the sign-up code
// (the invite was already used when the account was made, so the invite checks aren't run again).
export async function resendCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  const phone = String(f.get("sent") ?? "");
  if (!isE164(phone)) return { error: "Start again: type your number and send a new code." };
  if (!countryOfNumber(phone, await phoneCountries())) return { error: "We can't text numbers in that country right now." };
  const sb = await supabaseServer();
  const { error } = await notifier().text.send({ why: f.get("join") ? "join_again" : "sign_in", phone, by: sb });
  if (error && !/signup|not allowed|not found|user/i.test(`${error.code ?? ""} ${error.message}`)) return { error: sendProblem(error) };
  return { sent: phone, sentAt: Date.now() };
}
