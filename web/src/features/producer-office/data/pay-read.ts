import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { Due, PayCheck } from "../domain/pay-lines";
import { readRows } from "./call";

const PAGE_ROWS = 500;

/** Every row of a long list, a page at a time, so nothing is cut off. */
export async function readAll<T>(table: string, columns: string, eventId: string, order: string): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  const rows: T[] = [];
  if (!userId) return { rows, failed: true };
  for (;;) {
    const { data, error } = await sb.from(table).select(columns).eq("event_id", eventId).order(order).order("id").range(rows.length, rows.length + PAGE_ROWS - 1);
    if (error) return loaded<T>(null, error, table);
    rows.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < PAGE_ROWS) return { rows, failed: false };
  }
}

export const payoutsDue = (eventId: string) => readRows<Due>("payouts_due", { p_event: eventId });
export const payoutChecks = (eventId: string) => readAll<PayCheck>("payout_checks", "id,payee_key,payee_name,amount_cents,method,check_no,status,paid_at,void_reason", eventId, "paid_at");
