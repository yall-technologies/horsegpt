"use server";
import { resolveTxt } from "node:dns/promises";
import { revalidatePath } from "next/cache";
import { text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { TRY_AGAIN } from "@core/desk/words";
import { supabaseService } from "@core/supabase/service";
import { mySite } from "../data/my-site";
import { domainsOpen } from "../data/switches";
import { proofName } from "../domain/own-address";

/** Looks for the website's own key in the address's public records. Only then does the address count as the owner's. */
export async function checkOwnAddress(_: DeskResult, f: FormData): Promise<DeskResult> {
  const [found, on] = await Promise.all([mySite(text(f, "slug")), domainsOpen()]);
  if (found.state !== "ok" || !on) return STALE;
  const { id, domain, domain_key } = found.site, sb = supabaseService();
  if (!domain || !domain_key || !sb) return STALE;
  const records = await resolveTxt(proofName(domain)).catch(() => []);
  if (!records.some((r) => r.join("").trim() === domain_key)) return wrong("The key isn't there yet. New records can take a few hours to show. Check it again later.");
  const { error } = await sb.rpc("site_domain_ok", { p_site: id, p_domain: domain });
  if (error) { console.error("site_domain_ok", error.code, error.message); return wrong(TRY_AGAIN); }
  revalidatePath("/sites", "layout");
  return { ok: true, message: "It's proven to be yours." };
}
