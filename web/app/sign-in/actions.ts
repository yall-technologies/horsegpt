"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/safe-next";
import { getT } from "@/lib/i18n/server";
import { syncPrefCookies } from "@/lib/i18n/actions";

export type FormState = { error?: string; fields?: Record<string, string> };

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const t = await getT();
  if (!email || !password) return { error: t("auth.needBoth"), fields: { email } };
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { error: t("auth.noMatch"), fields: { email } };
  await syncPrefCookies().catch(() => {}); // this member's look and language on this device
  redirect(safeNext(form.get("next")));
}

export async function signOut() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/");
}
