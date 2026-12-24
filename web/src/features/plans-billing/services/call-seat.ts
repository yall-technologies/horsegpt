import "server-only";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { seatError, type SeatState } from "../domain/team-seats";

type SeatCall =
  | { fn: "team_seat_add"; args: { p_sub: string; p_email: string; p_role: string } }
  | { fn: "team_seat_remove" | "team_seat_accept"; args: { p_seat: string } }
  | { fn: "team_seat_set_role"; args: { p_seat: string; p_role: string } };

/** Runs one seat change. The database decides who may; this turns its answer into words and refreshes both screens. */
export async function callSeat({ fn, args }: SeatCall): Promise<SeatState> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc(fn, args);
  if (error) {
    const known = seatError(error.message);
    if (known === "failed") console.error("[plans]", fn, error.message);
    return { error: known };
  }
  revalidatePath("/plans");
  revalidatePath("/needs-you");
  return { ok: true };
}
