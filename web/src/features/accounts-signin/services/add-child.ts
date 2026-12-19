import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { said } from "../domain/parent-data-shared";

export async function addChild(first: string, last: string, birth: string, aiTraining: boolean) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("guardian_add_child", { p_first: first, p_last: last, p_birth_date: birth, p_consent_version: "child-account-2026-12", p_ai_training: aiTraining });
  return error ? { ok: false as const, error: said(error, "That didn't save. Try again.") } : { ok: true as const };
}
