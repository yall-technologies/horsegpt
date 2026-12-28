import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

type Numbers = { id: string; mare: string | null; stallion: string | null };

/** Real registration numbers for these breedings, given only to their two sides. */
export async function regNumbers(breedingIds: string[]): Promise<Map<string, Numbers>> {
  if (!breedingIds.length) return new Map();
  const sb = await supabaseServer();
  const r = await loadRows<Numbers>(sb.rpc("breeding_reg_numbers", { p_breedings: breedingIds }));
  return new Map(r.rows.map((n) => [n.id, n]));
}
