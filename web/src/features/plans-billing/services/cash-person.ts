import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { CashPerson } from "../domain/cash-types";

/** Who a "?to=" link names, and whether this member may ask or pay them. */
export async function cashPerson(handle: string | undefined): Promise<CashPerson | null> {
  if (!handle) return null;
  const { rows } = await loadRows<CashPerson>((await supabaseServer()).rpc("cash_person", { p_handle: handle }));
  return rows[0] ?? null;
}
