import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type Facts = {
  season_year: number; method: string | null; bred_dates: string[]; mare: string | null; mare_registry: string | null; recipient: string | null; stallion: string | null; stallion_registry: string | null;
  fee_cents?: number | null; booking_fee_cents?: number | null; chute_fee_cents?: number | null; live_foal?: boolean; foaled_on?: string | null; foal?: string | null; foal_sex?: string | null; foal_color?: string | null;
};
export type Signature = { side: "mare" | "stallion"; typed_name: string; for_minor: boolean; signed_at: string; words_mark: string };
export type Contract = {
  id: string; terms: Facts; body: string; state: "sent" | "signed" | "declined" | "void"; on_paper: boolean; sent_at: string; done_at: string | null; done_note: string | null; signatures: Signature[];
};
export type Certificate = { id: string; facts: Facts; typed_name: string; signed_at: string };

/** The contracts of one booking, newest first. Both sides read them. */
export async function loadContracts(breedingId: string): Promise<Loaded<Contract>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<Contract, "signatures"> & { breeding_contract_signatures: Signature[] | null }>(
    sb.from("breeding_contracts").select("id,terms,body,state,on_paper,sent_at,done_at,done_note,breeding_contract_signatures(side,typed_name,for_minor,signed_at,words_mark)").eq("breeding_id", breedingId).order("sent_at", { ascending: false }).limit(20));
  return { ...r, rows: r.rows.map(({ breeding_contract_signatures: s, ...c }) => ({ ...c, signatures: s ?? [] })) };
}
export async function loadCertificate(breedingId: string): Promise<Certificate | null> {
  const sb = await supabaseServer();
  return (await loadRows<Certificate>(sb.from("breeding_certificates").select("id,facts,typed_name,signed_at").eq("breeding_id", breedingId).limit(1))).rows[0] ?? null;
}
/** Which side of this breeding I'm on, a linked child's included. */
export async function mySide(breedingId: string): Promise<"mare" | "stallion" | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("breeding_party", { p_breeding: breedingId });
  return data === "mare" || data === "stallion" ? data : null;
}
/** The wording this stallion's contracts start from: his own when saved, else the Admin one. */
export async function contractWords(stallionId: string): Promise<string> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("breeding_contract_words", { p_stallion: stallionId });
  return typeof data === "string" ? data : "";
}
