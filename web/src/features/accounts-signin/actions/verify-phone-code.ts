"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@core/supabase/server";
import { requestHost } from "@core/supabase/cookie-options";
import { forgetInvite } from "../services/forget-invite";
import { nextForHost } from "../domain/safe-next";
import { cleanCode, isE164 } from "../domain/phone";
import { phoneSignInOn } from "./phone-sign-in-on";
import { AuthErr, PhoneState, off } from "../domain/phone-actions-shared";

const BARE_6 = 6;
function verifyProblem(e: AuthErr): string {
  const m = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (e?.status === 429 || /rate|too many/i.test(m)) return "Too many tries. Wait a minute, then send a new code.";
  if (/expired|invalid|otp/i.test(m)) return "That code is wrong or has expired. Check the text, or send a new code.";
  return "That didn't work. Check your signal and try again.";
}

// Step 2 (sign-in and sign-up): check the 6-digit code. A match signs the person in.
export async function verifyPhoneCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  const phone = String(f.get("sent") ?? "");
  const code = cleanCode(String(f.get("code") ?? ""));
  const keep = { sent: phone, sentAt: Number(f.get("sentAt") ?? 0) || undefined };
  if (!isE164(phone)) return { error: "Start again: type your number and send a new code." };
  if (code.length !== BARE_6) return { ...keep, error: "Type all 6 numbers from the text.", field: "code" };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.verifyOtp({ phone, token: code, type: "sms" });
  if (error || !data.session) return { ...keep, error: verifyProblem(error), field: "code" };
  await forgetInvite();
  // After joining, ask once for a backup email (skippable). Anyone who already has an email goes straight on.
  redirect(f.get("join") ? (data.user?.email ? "/setup" : "/setup/email") : nextForHost(requestHost((await headers()).get("host")), f.get("next")));
}
