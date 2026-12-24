import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { ComeBackReport } from "../domain/come-back-words";

/** Who came back, as counts. Null when it couldn't be read. */
export async function getComeBack(): Promise<ComeBackReport | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_come_back");
  return error ? null : (data as ComeBackReport);
}
