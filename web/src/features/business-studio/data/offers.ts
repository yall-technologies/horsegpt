import "server-only";
import { db } from "@core/data/db";
import { loadAll, loadRows } from "@core/data/safe";
import { ask } from "@core/desk/call";
import type { OfferShape, OfferState } from "../domain/offer";

export type Offer = OfferShape & OfferState & { id: string; title: string; details: string | null; code: string; max_uses: number | null; per_person: number; followers_only: boolean; saved: number; used: number };
export type LiveOffer = OfferShape & { id: string; title: string; details: string | null; ends_on: string | null; followers_only: boolean; left_over: number | null; my_pass: string | null; my_used: boolean; can_save: boolean };
const COLUMNS = "id,title,details,kind,percent_off,amount_cents,code,starts_on,ends_on,max_uses,per_person,followers_only,status";
type Use = { offer_id: string; used_at: string | null };

/** A page's own offers with how many people saved and used each. */
export async function pageOffers(page: string) {
  const { sb } = await db();
  const [offers, uses] = await Promise.all([
    loadRows<Omit<Offer, "saved" | "used">>(sb.from("page_offers").select(COLUMNS).eq("page_id", page).order("created_at", { ascending: false })),
    loadAll<Use>((from, to) => sb.from("page_offer_uses").select("offer_id,used_at").eq("page_id", page).order("id").range(from, to)),
  ]);
  if (uses.state !== "ok") return { rows: [], state: uses.state };
  const of = (id: string) => uses.rows.filter((u) => u.offer_id === id);
  return { ...offers, rows: offers.rows.map((o): Offer => ({ ...o, saved: of(o.id).length, used: of(o.id).filter((u) => u.used_at).length })) };
}
export const liveOffers = (page: string) => ask<LiveOffer>("page_offers_live", { p_page: page });
