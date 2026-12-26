import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type ScamSign = { id: string; kind: "words" | "link" | "built_in"; sign: string; why: string; is_on: boolean };

/** The warning signs the scam check looks for. Admins only, by the database. */
export async function listScamSigns() {
  const sb = await supabaseServer();
  return loadRows<ScamSign>(sb.from("scam_signs").select("id,kind,sign,why,is_on").order("kind", { ascending: false }).order("sign"));
}
export async function saveScamSign(kind: string, sign: string, why: string, reason: string) {
  const sb = await supabaseServer();
  return sb.rpc("admin_scam_sign_save", { p_kind: kind, p_sign: sign, p_why: why, p_reason: reason });
}
export async function setScamSign(id: string, on: boolean, reason: string) {
  const sb = await supabaseServer();
  return sb.rpc("admin_scam_sign_set", { p_id: id, p_on: on, p_reason: reason });
}
