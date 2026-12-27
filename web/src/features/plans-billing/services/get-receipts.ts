import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Receipt } from "../domain/my-plan";

const RECEIPTS_SHOWN = 24;

/** A member's own bills, newest first. An admin can read everyone's, so the account is named here too. */
export async function getReceipts(userId: string) {
  const sb = await supabaseServer();
  return loadRows<Receipt>(sb.from("invoices").select("id,status,gross_cents,currency,hosted_invoice_url,paid_at,created_at")
    .eq("account_id", userId).order("created_at", { ascending: false }).limit(RECEIPTS_SHOWN));
}
