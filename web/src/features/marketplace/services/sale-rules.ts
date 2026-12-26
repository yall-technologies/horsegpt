import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { STRICT_RULES, type SaleRules } from "../domain/order-release";

/** The sale steps as Admin set them. When they can't be read, both count as on, which is what the database does too. */
export async function loadSaleRules(): Promise<SaleRules> {
  const { data, error } = await (await supabaseServer()).rpc("sale_rules").maybeSingle<{ needs_release: boolean; problem_freezes: boolean }>();
  if (error || !data) return STRICT_RULES;
  return { needsRelease: data.needs_release, problemFreezes: data.problem_freezes };
}
