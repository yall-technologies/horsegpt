"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { isState } from "@/lib/states";
import { isAgeGroup } from "@features/trust-safety";

export type JoinState = { error?: string; field?: string; fields?: Record<string, string>; under13?: boolean };

// Google/Apple: check the same answers (no password), then record a short-lived claim so the account Google/Apple
// makes is let in by the invite. Returns a message to show, or null to go on to Google/Apple.
export async function prepareOAuth(form: FormData): Promise<{ error?: string; field?: string; under13?: boolean }> {
  const code = String(form.get("code") ?? "");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const first = String(form.get("first_name") ?? "").trim();
  const last = String(form.get("last_name") ?? "").trim();
  const state = String(form.get("state") ?? "");
  const age = String(form.get("age_group") ?? "");
  if (!isAgeGroup(age)) return { error: "Pick your age group first.", field: "age_group" };
  if (age === "under_13") return { under13: true };
  if (!first || !last) return { error: "Type your first and last name first.", field: first ? "last_name" : "first_name" };
  if (first.length > 60 || last.length > 60) return { error: "Names can be up to 60 letters.", field: "first_name" };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Type the email address this invite was sent to.", field: "email" };
  if (state && !isState(state)) return { error: "Pick your state from the list.", field: "state" };
  const sb = await supabaseServer();
  const { data: match } = await sb.rpc("invite_email_ok", { p_code: code, p_email: email });
  if (!match) return { error: "This invite was sent to a different email address, or it's used or expired. Use the invite's email, or ask for a new invite.", field: "email" };
  const { data: ok, error } = await sb.rpc("oauth_invite_claim", { p_code: code, p_email: email, p_first: first, p_last: last, p_state: state || null, p_age: age });
  if (error || !ok) return { error: "Google and Apple sign-up isn't available for this invite right now. Use a password below instead." };
  return {};
}

export async function join(_: JoinState, form: FormData): Promise<JoinState> {
  const code = String(form.get("code") ?? "");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const first = String(form.get("first_name") ?? "").trim();
  const last = String(form.get("last_name") ?? "").trim();
  const state = String(form.get("state") ?? "");
  const age = String(form.get("age_group") ?? "");
  const fields = { email, first_name: first, last_name: last, state, age_group: age };

  // Age first: a rider under 13 needs a parent-managed account, so nothing they typed is sent or kept.
  if (!isAgeGroup(age)) return { error: "Pick your age group.", field: "age_group", fields };
  if (age === "under_13") return { under13: true };

  if (!first || !last) return { error: "Type your first and last name.", field: first ? "last_name" : "first_name", fields };
  if (first.length > 60 || last.length > 60) return { error: "Names can be up to 60 letters.", field: "first_name", fields };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Type the email address this invite was sent to.", field: "email", fields };
  if (password.length < 10) return { error: "Use a password of at least 10 characters.", field: "password", fields };
  if (state && !isState(state)) return { error: "Pick your state from the list.", field: "state", fields };

  const sb = await supabaseServer();
  const { data: status } = await sb.rpc("invite_status", { p_code: code });
  if (status !== "ok") return { error: "This invite link is used, expired or turned off. Ask the person who invited you for a new one.", fields };
  const { data: match } = await sb.rpc("invite_email_ok", { p_code: code, p_email: email });
  if (!match) return { error: "This invite was sent to a different email address. Use that email, or ask for a new invite.", field: "email", fields };

  const { error } = await sb.auth.signUp({
    email,
    password,
    options: { data: { invite_code: code, first_name: first, last_name: last, residence_state: state || null, age_group: age } },
  });
  if (error) {
    if (/already registered|already exists/i.test(error.message)) return { error: "That email already has an account. Sign in instead.", fields };
    if (/password/i.test(error.message)) return { error: "Pick a stronger password (at least 10 characters, not a common one).", field: "password", fields };
    return { error: "Sign-up didn't go through. Check your details and try again.", fields };
  }
  redirect("/setup");
}
