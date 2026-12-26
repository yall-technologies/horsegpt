import "server-only";
import { supabaseService } from "@core/supabase/service";
import { requestIpHash } from "./request-ip-hash";

/** Keeps the proof that a member said yes to a business having their contact, and to texts or emails. False when it couldn't be kept.
 * words is the date of the wording the member read, so change it wherever that wording changes. */
export async function logContactConsent(p: { member: string; business: string; texts: boolean; emails: boolean; words: string }): Promise<boolean> {
  const ipHash = await requestIpHash();
  const svc = supabaseService();
  if (!ipHash || !svc) return false;
  const { error } = await svc.rpc("lane1_log_contact_consent", {
    p_member: p.member, p_business: p.business, p_version: p.words, p_ip_hash: ipHash, p_tcpa: p.texts, p_canspam: p.emails, p_opt_out: true, p_no_resell: true,
  });
  if (error) console.error("contact consent", error.message);
  return !error;
}
