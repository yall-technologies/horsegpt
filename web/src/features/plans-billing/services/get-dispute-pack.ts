import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { consentText } from "../domain/plan-catalog";
import type { DisputePack } from "../domain/dispute-pack";
import { sha256Hex } from "../domain/sha256-hex";

/** One dispute's evidence, or null when there is none. The wording a member agreed to is shown only when its saved fingerprint matches. */
export async function getDisputePack(id: string): Promise<DisputePack | null> {
  const { data, error } = await (await supabaseServer()).rpc("admin_dispute_pack", { p_id: id });
  if (error) throw new Error(`dispute pack: ${error.message}`);
  const pack = data as DisputePack | null;
  if (!pack?.consent) return pack;
  const text = consentText(pack.consent.interval);
  return { ...pack, consent: { ...pack.consent, text: (await sha256Hex(text)) === pack.consent.text_hash ? text : null } };
}
