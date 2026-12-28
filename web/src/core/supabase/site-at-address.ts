import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "./service";

/** The short name of the open ranch website whose owner proved this web address is theirs, or nothing. Off means nothing. */
export async function siteAtAddress(address: string | null): Promise<string | null> {
  const sb = supabaseService();
  if (!address || !sb || !(await readLiveFlag("site_domains"))) return null;
  const { data, error } = await sb.rpc("site_for_domain", { p_domain: address });
  if (error) console.error("site_for_domain", error.code, error.message);
  return typeof data === "string" ? data : null;
}
