import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

type Stuck = { id: string; from: string | null; to: string | null; cents: number; state: string; why: string | null; at: string };
type Book = { id: string; cents: number; at: string; undone: boolean; what: "sale" | "payment" | "undo" | "other"; who: string | null };
export type AdminCash = {
  money_on: boolean; wallets: number; set_up: number; open_requests: number; open_cents: number; sent_cents: number; uneven_books: number;
  pool_bps: number; level_bps: number[]; stuck: Stuck[]; books: Book[];
};

export async function loadAdminCash() {
  const got = await loadRows<AdminCash>((await supabaseServer()).rpc("admin_cash"));
  return { state: got.state, cash: got.rows[0] ?? null };
}
