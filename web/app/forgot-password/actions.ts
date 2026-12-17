"use server";
import { supabaseServer } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/email/send";
import { getT } from "@/lib/i18n/server";
import { resetRedirect } from "@/lib/auth/redirect-allowlist";

export type ForgotState = { sent?: boolean; error?: string; email?: string };

// Always shows the same answer, so nobody can use this page to find out who is a member.
export async function requestReset(_: ForgotState, form: FormData): Promise<ForgotState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: (await getT())("auth.badEmail"), email };
  const sb = await supabaseServer();
  await sb.auth.resetPasswordForEmail(email, { redirectTo: resetRedirect(await siteUrl()) });
  return { sent: true, email };
}
