"use server";
import { revalidatePath } from "next/cache";
import { siteUrl } from "@core/email/send";
import { supabaseServer } from "@core/supabase/server";
import { emailChangeRedirect } from "../config/redirect-allowlist";
import { EMAIL, SECURITY_PATH, type CareState } from "../domain/account-care";

/** Asks for a new sign-in email. The old one keeps working until the links in the emails are opened. */
export async function changeEmail(_: CareState, f: FormData): Promise<CareState> {
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Check the email address." };
  const { data, error } = await (await supabaseServer()).auth.updateUser({ email }, { emailRedirectTo: emailChangeRedirect(await siteUrl()) });
  if (error) {
    const why = `${error.code ?? ""} ${error.message}`;
    if (/already|exists|registered|taken/i.test(why)) return { error: "That email already has an account. Use a different one." };
    if (error.status === 429 || /rate|too many/i.test(why)) return { error: "Too many tries. Wait a few minutes, then try again." };
    return { error: "The email didn't change. Try again." };
  }
  revalidatePath(SECURITY_PATH);
  return { done: data.user?.email === email ? "Your sign-in email is changed." : "Check your email. Open the link we sent to the new address, and the one sent to your old address if you have one." };
}
