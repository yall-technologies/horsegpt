import "server-only";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import type { RefundLine } from "../domain/staff-people";

// Staff list, private notes and a member's bills. Every read is admin only in the database.
const INVOICE_PAGE = 50;
const REFUND_PAGE = 200;

export type StaffRow = { user_id: string; name: string; email: string | null; role: string; refund_limit_cents: number | null; granted_at: string };
export async function listStaff() {
  const sb = await supabaseServer();
  return loadRows<StaffRow>(sb.rpc("admin_list_admins"));
}

/** The refund limit a helper has with none of their own. Null when it can't be read. */
export async function usualRefundLimit(): Promise<number | null> {
  try {
    return (await liveNumbers(["helper_default_refund_limit_cents"])).helper_default_refund_limit_cents;
  } catch {
    return null;
  }
}

export type NoteRow = { id: string; body: string; author_name: string | null; mine: boolean; created_at: string };
export async function memberNotes(memberId: string) {
  const sb = await supabaseServer();
  return loadRows<NoteRow>(sb.rpc("admin_notes", { p_member: memberId }));
}

export type InvoiceRow = { id: string; status: string; gross_cents: number; paid_at: string | null; created_at: string };
export async function memberInvoices(memberId: string) {
  const sb = await supabaseServer();
  const [invoices, refunds] = await Promise.all([
    loadRows<InvoiceRow>(sb.from("invoices").select("id,status,gross_cents,paid_at,created_at")
      .eq("account_id", memberId).order("created_at", { ascending: false }).limit(INVOICE_PAGE)),
    loadRows<RefundLine>(sb.from("refunds").select("invoice_id,amount_cents,status,kind")
      .eq("account_id", memberId).order("created_at", { ascending: false }).limit(REFUND_PAGE)),
  ]);
  return { invoices, refunds };
}
