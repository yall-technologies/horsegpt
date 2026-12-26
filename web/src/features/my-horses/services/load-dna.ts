import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { DnaTest } from "../domain/dna-test";

/** The DNA tests on a horse that I may see, newest first. */
export const loadDna = async (animalId: string): Promise<Loaded<DnaTest>> =>
  loadRows<DnaTest>((await supabaseServer()).from("horse_dna_tests").select("id,test,lab,sent_on,back_on,result,is_shown").eq("animal_id", animalId).order("created_at", { ascending: false }));
