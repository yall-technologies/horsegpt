import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import type { RequestKind, RequestStatus } from "../domain/requests";
import { numbers, readRows } from "./call";

export type EntryRequest = {
  id: string; entry_id: string; kind: RequestKind; status: RequestStatus; class_name: string; horse_name: string | null; from_name: string; to_name: string | null;
  to_horse: string | null; reason: string | null; answer: string | null; amount_cents: number; fee_cents: number; card_back_cents: number; mine: boolean; to_me: boolean; created_at: string;
};
export type OwedRow = { user_id: string; name: string; entries: number; total_cents: number; paid_cents: number; credit_cents: number };

// Read once per page: every entry row asks for the same list.
export const entryRequests = cache(async (eventId: string) => {
  const r = await readRows<EntryRequest>("entry_requests_list", { p_event: eventId });
  return { failed: r.failed, rows: r.rows.map((x) => numbers(x, ["amount_cents", "fee_cents", "card_back_cents"])) };
});
export async function owedList(eventId: string) {
  const r = await readRows<OwedRow>("event_owed_list", { p_event: eventId });
  return { failed: r.failed, rows: r.rows.map((x) => numbers(x, ["total_cents", "paid_cents", "credit_cents"])) };
}
/** Credit the signed-in member holds with the office that runs this event. 0 when it can't be read. */
export async function creditLeft(eventId: string): Promise<number> {
  const { sb, userId } = await db();
  if (!userId) return 0;
  const { data, error } = await sb.rpc("event_credit_left", { p_event: eventId });
  if (error) console.error("[events] event_credit_left:", error.message);
  return Number(data ?? 0);
}
