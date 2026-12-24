import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Signals } from "../domain/signal-words";

/** Speed, traffic, errors and load over the last p_minutes. Null when it couldn't be read. */
export async function getSignals(minutes: number): Promise<Signals | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_signals", { p_minutes: minutes });
  return error ? null : (data as Signals);
}
