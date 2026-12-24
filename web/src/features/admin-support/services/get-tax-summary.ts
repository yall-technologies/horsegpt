import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type TaxSummary = { people: number; ready: number; foreign: number; waiting: number; paid_cents: number; limit_cents: number };

/** How many people are owed a tax form for a year. Null when it couldn't be read. */
export async function getTaxSummary(year: number): Promise<TaxSummary | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_1099_summary", { p_year: year });
  return error ? null : (data as TaxSummary);
}
