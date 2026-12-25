import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type AiCheck = { ref: string; label: string; result: string; why: string; down_since: string | null; checked_at: string };

/** What the last look found at each AI account. Admins only (row rules). */
export async function listAiChecks(): Promise<Loaded<AiCheck>> {
  const sb = await supabaseServer();
  return loadRows<AiCheck>(sb.from("ai_account_checks").select("ref, label, result, why, down_since, checked_at").order("label"));
}
