import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { said } from "../domain/parent-data-shared";

export async function reactivateMyAccount() {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("reactivate_my_account");
  return error ? { ok: false as const, error: said(error, "That didn't work. Try again.") } : { ok: true as const };
}
