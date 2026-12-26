import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { OfferShape } from "../domain/offer";

export type Kit = { id: string; business_id: string; tier: string; headline: string | null; line: string | null; code: string; scans: number; offer_id: string | null; page_offers: (OfferShape & { title: string; code: string }) | null };
const COLUMNS = "id,business_id,tier,headline,line,code,scans,offer_id,page_offers(title,code,kind,percent_off,amount_cents)";

export async function pageKits(page: string) {
  const { sb } = await db();
  return loadRows<Kit>(sb.from("studio_promo_kits").select(COLUMNS).eq("business_id", page).not("code", "is", null).order("created_at", { ascending: false }));
}
export async function oneKit(id: string): Promise<Kit | null> {
  const { sb } = await db();
  return (await loadRows<Kit>(sb.from("studio_promo_kits").select(COLUMNS).eq("id", id).not("code", "is", null).limit(1))).rows[0] ?? null;
}
