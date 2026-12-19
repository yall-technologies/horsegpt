"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/safe-next";
import { cleanCode, isE164, normalizePhone } from "@/lib/auth/phone";
import { isState } from "@/lib/states";
import { isAgeGroup } from "@features/trust-safety";

// Sign-in and invite sign-up with a cell number and a texted code (Supabase phone OTP).
// Off unless PHONE_SIGNIN=1: nothing here runs until the text-message provider is set up in Supabase.

export type PhoneState = { error?: string; field?: string; sent?: string; sentAt?: number; fields?: Record<string, string>; under13?: boolean };
const off = (): PhoneState => ({ error: "Signing in with a cell number isn't switched on yet. Use your email instead." });
export const phoneSignInOn = async () => process.env.PHONE_SIGNIN === "1";

type AuthErr = { message?: string; code?: string; status?: number } | null;
function sendProblem(e: AuthErr): string {
  const m = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (e?.status === 429 || /rate|too many|seconds/i.test(m)) return "We sent a lot of codes just now. Wait a minute, then try again.";
  if (/invalid.*phone|phone.*invalid/i.test(m)) return "That number can't get texts from us. Check it, or use your email instead.";
  if (/provider|sms.*(disabled|not enabled)|phone.*(disabled|not enabled)/i.test(m)) return "Texting codes isn't working right now. Use your email instead.";
  return "The code didn't send. Check your signal and try again.";
}
function verifyProblem(e: AuthErr): string {
  const m = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (e?.status === 429 || /rate|too many/i.test(m)) return "Too many tries. Wait a minute, then send a new code.";
  if (/expired|invalid|otp/i.test(m)) return "That code is wrong or has expired. Check the text, or send a new code.";
  return "That didn't work. Check your signal and try again.";
}

const RESUME_NO = "We can't finish a sign-up for that number. Check it's the number you used. If you're not sure, ask the person who invited you for a new invite.";

// A used invite can still be finished by the same number if that sign-up never got as far as typing the code.
// Sends the sign-up code again. Returns null when this isn't that case (or the text didn't send, with the reason).
async function resumeJoin(sb: Awaited<ReturnType<typeof supabaseServer>>, code: string, e164: string, fields: Record<string, string>): Promise<PhoneState | null> {
  const { data: status } = await sb.rpc("invite_status", { p_code: code });
  if (status !== "used") return null;
  const { data: ok } = await sb.rpc("invite_phone_resume_ok", { p_code: code, p_phone: e164 });
  if (ok !== true) return null;
  const { error } = await sb.auth.resend({ type: "sms", phone: e164 });
  if (error) return { error: sendProblem(error), field: "phone", fields };
  return { sent: e164, sentAt: Date.now(), fields };
}

// Step 1 of sign-in: text a code. Never makes a new account (HorseGPT is invite-only), and the answer is the same
// whether or not the number has an account, so the form can't be used to find out who's a member.
export async function sendSignInCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  const country = String(f.get("country") ?? "US");
  const typed = String(f.get("phone") ?? "");
  const n = normalizePhone(typed, country);
  if (!n.ok) return { error: n.error, field: "phone", fields: { phone: typed, country } };
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithOtp({ phone: n.e164, options: { shouldCreateUser: false } });
  if (error && !/signup|not allowed|not found|user/i.test(`${error.code ?? ""} ${error.message}`)) {
    return { error: sendProblem(error), field: "phone", fields: { phone: typed, country } };
  }
  return { sent: n.e164, sentAt: Date.now(), fields: { phone: typed, country } };
}

// Step 2 (sign-in and sign-up): check the 6-digit code. A match signs the person in.
export async function verifyPhoneCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  const phone = String(f.get("sent") ?? "");
  const code = cleanCode(String(f.get("code") ?? ""));
  const keep = { sent: phone, sentAt: Number(f.get("sentAt") ?? 0) || undefined };
  if (!isE164(phone)) return { error: "Start again: type your number and send a new code." };
  if (code.length !== 6) return { ...keep, error: "Type all 6 numbers from the text.", field: "code" };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.verifyOtp({ phone, token: code, type: "sms" });
  if (error || !data.session) return { ...keep, error: verifyProblem(error), field: "code" };
  // After joining, ask once for a backup email (skippable). Anyone who already has an email goes straight on.
  redirect(f.get("join") ? (data.user?.email ? "/setup" : "/setup/email") : safeNext(f.get("next")));
}

// Invite sign-up with a cell number. Same checks as the email sign-up (age first, names, state), then the invite must
// be for this number. The account is made when the code is sent (the database checks the invite again then);
// it can only be used once the code is typed in.
export async function sendJoinCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  const code = String(f.get("code") ?? "").slice(0, 40);
  const country = String(f.get("country") ?? "US");
  const typed = String(f.get("phone") ?? "");
  // "Started joining with your cell number? Finish here": number only, no profile fields.
  if (f.get("resume")) {
    const r = normalizePhone(typed, country);
    if (!r.ok) return { error: r.error, field: "phone", fields: { phone: typed, country } };
    const sb = await supabaseServer();
    return (await resumeJoin(sb, code, r.e164, { phone: typed, country })) ?? { error: RESUME_NO, field: "phone", fields: { phone: typed, country } };
  }
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const first = String(f.get("first_name") ?? "").trim();
  const last = String(f.get("last_name") ?? "").trim();
  const state = String(f.get("state") ?? "");
  const age = String(f.get("age_group") ?? "");
  const fields = { phone: typed, country, email, first_name: first, last_name: last, state, age_group: age };

  if (!isAgeGroup(age)) return { error: "Pick your age group.", field: "age_group", fields };
  if (age === "under_13") return { under13: true };
  if (!first || !last) return { error: "Type your first and last name.", field: first ? "last_name" : "first_name", fields };
  if (first.length > 60 || last.length > 60) return { error: "Names can be up to 60 letters.", field: "first_name", fields };
  const n = normalizePhone(typed, country);
  if (!n.ok) return { error: n.error, field: "phone", fields };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Check your email address, or leave it empty.", field: "email", fields };
  if (state && !isState(state)) return { error: "Pick your state from the list.", field: "state", fields };

  const sb = await supabaseServer();
  const { data: status } = await sb.rpc("invite_status", { p_code: code });
  if (status === "used") {
    const again = await resumeJoin(sb, code, n.e164, fields);
    if (again) return again;
  }
  if (status !== "ok") return { error: "This invite link is used, expired or turned off. Ask the person who invited you for a new one.", fields };
  const { data: match, error: matchErr } = await sb.rpc("invite_phone_ok", { p_code: code, p_phone: n.e164 });
  if (matchErr) return { error: "Joining with a cell number isn't switched on yet. Use the email this invite was sent to.", fields };
  if (!match) return { error: "This invite was sent to a different number. Use that number, or ask for a new invite.", field: "phone", fields };

  const { error } = await sb.auth.signInWithOtp({
    phone: n.e164,
    options: { shouldCreateUser: true, data: { invite_code: code, first_name: first, last_name: last, residence_state: state || null, age_group: age, contact_email: email || null } },
  });
  if (error) {
    const m = `${error.code ?? ""} ${error.message}`;
    if (/already|exists|registered|HG_PHONE_TAKEN/i.test(m)) return { error: "That number already has an account. Sign in instead.", field: "phone", fields };
    if (/database error|HG_INVITE/i.test(m)) return { error: "Sign-up didn't go through. Check that this is the number the invite was sent to.", field: "phone", fields };
    return { error: sendProblem(error), field: "phone", fields };
  }
  return { sent: n.e164, sentAt: Date.now(), fields };
}

// "Send a new code" on the code screen. Sign-in sends a fresh sign-in code; sign-up re-sends the sign-up code
// (the invite was already used when the account was made, so the invite checks aren't run again).
export async function resendCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  const phone = String(f.get("sent") ?? "");
  if (!isE164(phone)) return { error: "Start again: type your number and send a new code." };
  const sb = await supabaseServer();
  const { error } = f.get("join")
    ? await sb.auth.resend({ type: "sms", phone })
    : await sb.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
  if (error && !/signup|not allowed|not found|user/i.test(`${error.code ?? ""} ${error.message}`)) return { error: sendProblem(error) };
  return { sent: phone, sentAt: Date.now() };
}
