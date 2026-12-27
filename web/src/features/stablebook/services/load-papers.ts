import "server-only";
import { ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { Paper } from "../domain/papers";

type Row = Omit<Paper, "made_on"> & { created_at: string };

/** The papers made for a horse while this owner has had it, newest first. The day each was made is the day where the reader is. */
export async function loadPapers(animalId: string): Promise<Loaded<Paper>> {
  const [tz, sb] = [await getTz(), await supabaseServer()];
  const { rows, state } = await loadRows<Row>(sb.from("horse_papers").select("id,code,facts,dna_checked,breed_papers,created_at,stopped_at").eq("animal_id", animalId).order("created_at", { ascending: false }).limit(LIST.papers));
  return { state, rows: rows.map(({ created_at, ...p }) => ({ ...p, made_on: ymdIn(created_at, tz) })) };
}
