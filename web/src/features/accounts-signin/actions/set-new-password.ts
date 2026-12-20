"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@core/supabase/server";
import { requestHost } from "@core/supabase/cookie-options";
import { nextForHost, passwordProblem } from "../domain/safe-next";
import { getT } from "@core/i18n/server";

const BARE_10 = 10;
export type ResetState = { error?: string };

export async function setNewPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const pw = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  const problem = passwordProblem(pw, again);
  if (problem) {
    const t = await getT();
    return { error: pw.trim().length < BARE_10 ? t("auth.pwShort") : pw.length > 200 ? t("auth.pwLong") : t("auth.pwMismatch") };
  }
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { error: (await getT())("auth.linkExpired") };
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) return { error: (await getT())("auth.notChanged") };
  redirect(nextForHost(requestHost((await headers()).get("host")), undefined));
}
