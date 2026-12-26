import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { CashWaiting } from "../domain/cash-types";

export async function waitingCash() {
  return loadRows<CashWaiting>((await supabaseServer()).rpc("cash_waiting"));
}
