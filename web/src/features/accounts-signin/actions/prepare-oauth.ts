"use server";
import { supabaseServer } from "@core/supabase/server";
import { isState } from "@core/config/states";
import { isAgeGroup } from "@features/trust-safety";

// Google/Apple: check the same answers (no password), then record a short-lived claim so the account Google/Apple
// makes is let in by the invite. Returns a message to show, or null to go on to Google/Apple.
const BARE_60 = 60;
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
  if (first.length > BARE_60 || last.length > BARE_60) return { error: "Names can be up to 60 letters.", field: "first_name" };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Type the email address this invite was sent to.", field: "email" };
  if (state && !isState(state)) return { error: "Pick your state from the list.", field: "state" };
  const sb = await supabaseServer();
  const { data: match } = await sb.rpc("invite_email_ok", { p_code: code, p_email: email });
  if (!match) return { error: "This invite was sent to a different email address, or it's used or expired. Use the invite's email, or ask for a new invite.", field: "email" };
  const { data: ok, error } = await sb.rpc("oauth_invite_claim", { p_code: code, p_email: email, p_first: first, p_last: last, p_state: state || null, p_age: age });
  if (error || !ok) return { error: "Google and Apple sign-up isn't available for this invite right now. Use a password below instead." };
  return {};
}
