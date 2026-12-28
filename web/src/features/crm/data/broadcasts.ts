import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Sent = { id: string; title: string | null; body: string; reached: number; sent_at: string | null; created_at: string };
const PAST_SHOWN = 100;

export async function pastMessages(page: string) {
  const { sb } = await db();
  return loadRows<Sent>(sb.from("crm_broadcasts").select("id,title,body,reached,sent_at,created_at").eq("business_id", page).eq("status", "sent").order("created_at", { ascending: false }).limit(PAST_SHOWN));
}
