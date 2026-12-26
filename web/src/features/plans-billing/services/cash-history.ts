import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { CashLine } from "../domain/cash-types";

const LINES = 20;

/** One page of history, and where the next one starts. One extra line is read to know whether there is a next one. */
export async function cashHistory(before: string | null, beforeId: string | null) {
  const got = await loadRows<CashLine>((await supabaseServer()).rpc("cash_history", { p_before: before, p_before_id: beforeId, p_limit: LINES + 1 }));
  const rows = got.rows.slice(0, LINES);
  const last = got.rows.length > LINES ? rows.at(-1) : undefined;
  return { state: got.state, rows, next: last ? { at: last.at, id: last.id } : null };
}
