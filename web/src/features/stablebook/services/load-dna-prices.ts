import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { DnaPrice } from "../domain/dna-order";

/** The labs and prices Admin keeps, by name. */
export const loadDnaPrices = async (): Promise<Loaded<DnaPrice>> =>
  loadRows<DnaPrice>((await supabaseServer()).from("stablebook_dna_prices").select("lab_key,lab_label,price_cents,status").order("lab_label"));
