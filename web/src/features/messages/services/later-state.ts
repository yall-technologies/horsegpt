import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { laterStateOf } from "../domain/later-words";
import type { LaterState } from "../domain/types";

/** Whether messages set for later go out on time right now. No answer means the screens promise less, not more. */
export async function laterState(): Promise<LaterState> {
  const { data } = await (await supabaseServer()).rpc("msg_later_state");
  return laterStateOf(data);
}
