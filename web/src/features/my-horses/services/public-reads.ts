import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type HorseCardData = { id: string; unclaimed: boolean; name: string; barn_name?: string | null; species?: string; breed?: string | null; sex?: string | null;
  color?: string | null; foal_year?: number | null; markings?: string | null; registry_ref?: string | null; sale_status?: string;
  place?: { page?: string; page_id?: string; text?: string }; pedigree?: { side: string; name: string | null; id: string | null }[];
  people?: { role: string; name: string | null }[]; ids?: { kind: string; registry: string | null; value: string }[] };
export type SearchHit = { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; foal_year: number | null; unclaimed: boolean };

// The one read of a horse's fields (each group only if its owner setting lets this caller see it).
export async function horseCard(id: string): Promise<HorseCardData | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("horse_fields", { p_animal: id });
  return (data ?? null) as HorseCardData | null;
}
