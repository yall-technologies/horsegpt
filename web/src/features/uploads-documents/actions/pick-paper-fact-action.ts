"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

/** Two papers disagree: the horse's owner says which one is right. Both stay on file. */
export async function pickPaperFactAction(factId: string, horseId: string): Promise<{ ok: boolean }> {
  if (!/^[0-9a-f-]{36}$/i.test(factId)) return { ok: false };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("fact_pick", { p_fact: factId });
  if (error) { console.error("[uploads] fact_pick:", error.message); return { ok: false }; }
  revalidatePath(`/horses/a-${horseId}`);
  return { ok: true };
}
