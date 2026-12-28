import "server-only";
import { db, loaded } from "@core/data/db";
import { readRows } from "./call";

export type Clip = { id: string; entry_id: string; event_id: string; url: string; price_cents: number | null; partner: string | null; back_number: string | null; horse_name: string; class_name: string; opened: number };
export type VideoPartner = { id: string; name: string; site: string | null; share_percent: number | string; is_on: boolean };
export type VideoSale = { id: string; partner_id: string; month: string; sales_cents: number; share_percent: number | string; share_cents: number };
const SALES_SHOWN = 120;

/** With an event, the office sees every video there. Without one, only the member's own. */
export const runClips = (eventId: string | null) => readRows<Clip>("run_clips_list", { p_event: eventId });
export const videoPartnersOn = () => readRows<{ id: string; name: string }>("video_partners_on");

/** Staff only: the database shows these tables to nobody else. */
export async function videoMoney() {
  const { sb } = await db();
  const [p, s] = await Promise.all([
    sb.from("video_partners").select("id,name,site,share_percent,is_on").order("name"),
    sb.from("video_partner_sales").select("id,partner_id,month,sales_cents,share_percent,share_cents").order("month", { ascending: false }).limit(SALES_SHOWN),
  ]);
  const partners = loaded((p.data ?? []) as VideoPartner[], p.error, "video_partners");
  const sales = loaded((s.data ?? []) as VideoSale[], s.error, "video_partner_sales");
  return { partners: partners.rows, sales: sales.rows, failed: partners.failed || sales.failed };
}
