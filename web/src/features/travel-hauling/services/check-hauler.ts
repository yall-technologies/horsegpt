import "server-only";
import { supabaseService } from "@core/supabase/service";
import { haulerFacts } from "../domain/hauler-record";
import { haulerIsTheirs } from "../domain/hauler-is-theirs";
import { lookUpHauler } from "./look-up-hauler";

export type HaulerCheck = "proven" | "not_theirs" | "none" | "unreachable";

/** Checks one member's USDOT number and saves what the record says. When the record can't be reached, what we had stays with its old date. */
export async function checkHauler(userId: string, usdot: string): Promise<HaulerCheck> {
  const sb = supabaseService();
  const found = await lookUpHauler(usdot);
  if (!sb || found.state === "unreachable") return "unreachable";
  const { data } = await sb.auth.admin.getUserById(userId);
  const u = data.user;
  if (!u) return "unreachable";
  if (found.state === "none") {
    // The number has left the federal list: nothing good may keep showing for it.
    await sb.from("hauler_records").update({ company_active: false, for_hire: false, insured_cents: 0, required_cents: 0, checked_at: new Date().toISOString() }).eq("user_id", userId).eq("usdot_number", usdot);
    return "none";
  }
  const f = haulerFacts(found.company, found.permissions);
  const proven = haulerIsTheirs({ phone: u.phone_confirmed_at ? u.phone ?? null : null, email: u.email_confirmed_at ? u.email ?? null : null }, found.company, found.permissions);
  const { error } = await sb.from("hauler_records").upsert({
    user_id: userId, usdot_number: usdot, legal_name: f.legalName, base_state: f.state, company_active: f.companyActive, for_hire: f.forHire,
    insured_cents: f.insuredCents, required_cents: f.requiredCents, proven, checked_at: new Date().toISOString(),
  });
  if (error) return "unreachable";
  return proven ? "proven" : "not_theirs";
}
