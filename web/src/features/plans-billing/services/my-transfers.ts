import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { transferLine, type TransferLine, type TransferRow } from "../domain/transfer-line";

const NEWEST = 20;

// The member's own newest cash transfers. Row security already limits the table to people on each transfer; an admin
// can read them all, so the member is named here too.
export async function myTransfers(userId: string): Promise<TransferLine[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("cash_transfers")
    .select("id, from_owner_id, to_owner_id, to_handle, kind, amount_cents, status, created_at")
    .or(`from_owner_id.eq.${userId},to_owner_id.eq.${userId}`)
    .order("created_at", { ascending: false }).limit(NEWEST);
  return ((data ?? []) as TransferRow[]).map((r) => transferLine(r, userId));
}
