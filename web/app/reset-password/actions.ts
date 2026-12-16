"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { passwordProblem } from "@/lib/auth/safe-next";

export type ResetState = { error?: string };

export async function setNewPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const pw = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  const problem = passwordProblem(pw, again);
  if (problem) return { error: problem };
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { error: "Your reset link has expired. Ask for a new one." };
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) return { error: "The password wasn't changed. Try a different one." };
  redirect("/chat");
}
