import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { Paper } from "../domain/papers";

/** The papers made for a horse while this owner has had it, newest first. */
export const loadPapers = async (animalId: string): Promise<Loaded<Paper>> =>
  loadRows<Paper>((await supabaseServer()).from("horse_papers").select("id,code,facts,dna_checked,breed_papers,created_at,stopped_at").eq("animal_id", animalId).order("created_at", { ascending: false }).limit(LIST.papers));
