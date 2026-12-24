import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type MyPayout = {
  id: string; amount_cents: number; state: "started" | "asked" | "held" | "paid" | "failed"; reason_code: string | null; happened_at: string; tries_left: number;
};

/** The signed-in member's payouts, newest first. null means they couldn't load. */
export async function getMyPayouts(): Promise<MyPayout[] | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_payouts");
  return error ? null : (data as MyPayout[]);
}
