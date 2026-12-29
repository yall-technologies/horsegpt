"use server";
import { notifier } from "@core/notify/notifier";
import { supabaseServer } from "@core/supabase/server";
import { normalizePhone } from "../domain/phone";
import { phoneCountries } from "@core/phone/live";
import { isState } from "@core/config/states";
import { isAgeGroup } from "@features/trust-safety";
import { phoneSignInOn } from "./phone-sign-in-on";
import { turnstileOk } from "../services/turnstile-ok";
import { PhoneState, off, sendProblem } from "../domain/phone-actions-shared";

const BARE_40 = 40;
const BARE_60 = 60;
const RESUME_NO = "We can't finish a sign-up for that number. Check it's the number you used. If you're not sure, ask the person who invited you for a new invite.";

// A used invite can still be finished by the same number if that sign-up never got as far as typing the code.
// Sends the sign-up code again. Returns null when this isn't that case (or the text didn't send, with the reason).
async function resumeJoin(sb: Awaited<ReturnType<typeof supabaseServer>>, code: string, e164: string, fields: Record<string, string>): Promise<PhoneState | null> {
  const { data: status } = await sb.rpc("invite_status", { p_code: code });
  if (status !== "used") return null;
  const { data: ok } = await sb.rpc("invite_phone_resume_ok", { p_code: code, p_phone: e164 });
  if (ok !== true) return null;
  const { error } = await notifier().text.send({ why: "join_again", phone: e164, by: sb });
  if (error) return { error: sendProblem(error), field: "phone", fields };
  return { sent: e164, sentAt: Date.now(), fields };
}

// Invite sign-up with a cell number. Same checks as the email sign-up (age first, names, state), then the invite must
// be for this number. The account is made when the code is sent (the database checks the invite again then);
// it can only be used once the code is typed in.
export async function sendJoinCode(_: PhoneState, f: FormData): Promise<PhoneState> {
  if (!(await phoneSignInOn())) return off();
  if (!(await turnstileOk(String(f.get("cf-turnstile-response") ?? "")))) {
    return { error: "Confirm you are a person, then try again." };
  }
  const code = String(f.get("code") ?? "").slice(0, BARE_40);
  const country = String(f.get("country") ?? "US");
  const typed = String(f.get("phone") ?? "");
  // "Started joining with your cell number? Finish here": number only, no profile fields.
  if (f.get("resume")) {
    const r = normalizePhone(typed, country, await phoneCountries());
    if (!r.ok) return { error: r.error, field: "phone", fields: { phone: typed, country } };
    const sb = await supabaseServer();
    return (await resumeJoin(sb, code, r.e164, { phone: typed, country })) ?? { error: RESUME_NO, field: "phone", fields: { phone: typed, country } };
  }
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const first = String(f.get("first_name") ?? "").trim();
  const last = String(f.get("last_name") ?? "").trim();
  const state = String(f.get("state") ?? "");
  const age = String(f.get("age_group") ?? "");
  const username = String(f.get("username") ?? "").trim().toLowerCase();
  const smsTx = f.get("sms_transactional") === "1";
  const smsMk = f.get("sms_marketing") === "1";
  const fields = { phone: typed, country, email, first_name: first, last_name: last, state, age_group: age, username };

  if (!isAgeGroup(age)) return { error: "Pick your age group.", field: "age_group", fields };
  if (age === "under_13") return { under13: true };
  if (!first || !last) return { error: "Type your first and last name.", field: first ? "last_name" : "first_name", fields };
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return { error: "Pick a username with 3 to 24 letters, numbers or underscores.", field: "username", fields };
  if (!smsTx) return { error: "Account texts are required so we can send your sign-in code.", field: "sms_transactional", fields };
  if (first.length > BARE_60 || last.length > BARE_60) return { error: "Names can be up to 60 letters.", field: "first_name", fields };
  const n = normalizePhone(typed, country, await phoneCountries());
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
  const reusable = code.startsWith("@") || code.startsWith("house");
  if (!reusable) {
    const { data: match, error: matchErr } = await sb.rpc("invite_phone_ok", { p_code: code, p_phone: n.e164 });
    if (matchErr) return { error: "Joining with a cell number isn't switched on yet. Use the email this invite was sent to.", fields };
    if (!match) return { error: "This invite was sent to a different number. Use that number, or ask for a new invite.", field: "phone", fields };
  }

  const { error } = await notifier().text.send({
    why: "join", phone: n.e164, by: sb,
    about: { invite_code: code, first_name: first, last_name: last, residence_state: state || null, age_group: age, contact_email: email || null, username, sms_transactional: smsTx, sms_marketing: smsMk, sms_consent_version: "2026-12-21" },
  });
  if (error) {
    const m = `${error.code ?? ""} ${error.message}`;
    if (/already|exists|registered|HG_PHONE_TAKEN/i.test(m)) return { error: "That number already has an account. Sign in instead.", field: "phone", fields };
    if (/database error|HG_INVITE/i.test(m)) return { error: "Sign-up didn't go through. Check that this is the number the invite was sent to.", field: "phone", fields };
    return { error: sendProblem(error), field: "phone", fields };
  }
  return { sent: n.e164, sentAt: Date.now(), fields };
}
