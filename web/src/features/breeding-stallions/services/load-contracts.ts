import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Contract } from "../domain/papers-types";
import { PAST_SHOWN } from "../domain/list-sizes";

/** The contracts of one booking, newest first, for both sides. The words come back empty for someone under 18 with no linked parent. */
export async function loadContracts(breedingId: string): Promise<Loaded<Contract>> {
  const sb = await supabaseServer();
  return loadRows<Contract>(sb.rpc("breeding_contract_list", { p_breeding: breedingId, p_limit: PAST_SHOWN }));
}
