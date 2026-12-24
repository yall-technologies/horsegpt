"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@core/supabase/server";
import { requestHost } from "@core/supabase/cookie-options";
import { forgetInvite } from "../services/forget-invite";
import { nextForHost } from "../domain/safe-next";
import { getT } from "@core/i18n/server";
import { syncPrefCookies } from "@core/i18n/actions";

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
  await forgetInvite();
  redirect(nextForHost(requestHost((await headers()).get("host")), form.get("next")));
}
