"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type EmailBackupState = { error?: string; email?: string };

// Saves a backup email. Supabase sends a link to confirm it; the account keeps working either way.
export async function addBackupEmail(_: EmailBackupState, f: FormData): Promise<EmailBackupState> {
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Check your email address, or skip this for now.", email };
  const sb = await supabaseServer();
  const { error } = await sb.auth.updateUser({ email });
  if (error) {
    if (/already|exists|registered|taken/i.test(`${error.code ?? ""} ${error.message}`)) return { error: "That email already has an account. Use a different one, or skip this for now.", email };
    return { error: "The email didn't save. Check your signal and try again, or skip this for now.", email };
  }
  redirect("/setup");
}
