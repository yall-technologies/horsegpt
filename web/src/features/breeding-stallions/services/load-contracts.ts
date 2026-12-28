import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Signature, Contract } from "../domain/papers-types";
import { PAST_SHOWN } from "../domain/list-sizes";

/** The contracts of one booking, newest first. Both sides read them. */
export async function loadContracts(breedingId: string): Promise<Loaded<Contract>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<Contract, "signatures"> & { breeding_contract_signatures: Signature[] | null }>(
    sb.from("breeding_contracts").select("id,terms,body,state,on_paper,sent_at,done_at,done_note,breeding_contract_signatures(side,typed_name,for_minor,signed_at,words_mark)").eq("breeding_id", breedingId).order("sent_at", { ascending: false }).limit(PAST_SHOWN));
  return { ...r, rows: r.rows.map(({ breeding_contract_signatures: s, ...c }) => ({ ...c, signatures: s ?? [] })) };
}
