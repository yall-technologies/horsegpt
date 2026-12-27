import "server-only";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { seatError, type SeatState } from "../domain/team-seats";

/** Runs one seat change in the database, which checks who may do it, and says how it went. */
export async function runSeat(fn: string, args: Record<string, string>, done: string): Promise<SeatState> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc(fn, args);
  if (error) return { ok: false, message: seatError(error.message) };
  revalidatePath("/plans/team");
  return { ok: true, message: done };
}
