import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { said } from "../domain/parent-data-shared";

export async function setChildTraining(child: string, yes: boolean) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("guardian_set_child_ai_training", { p_child: child, p_yes: yes });
  return error ? { ok: false as const, error: said(error, "That didn't save. Try again.") } : { ok: true as const };
}
