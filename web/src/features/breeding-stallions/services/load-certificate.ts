import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Certificate } from "../domain/papers-types";

export async function loadCertificate(breedingId: string): Promise<Certificate | null> {
  const sb = await supabaseServer();
  return (await loadRows<Certificate>(sb.from("breeding_certificates").select("id,facts,typed_name,signed_at").eq("breeding_id", breedingId).limit(1))).rows[0] ?? null;
}
