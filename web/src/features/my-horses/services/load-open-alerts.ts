import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { OpenAlert } from "../domain/alert";

/** Every horse posted as missing or stolen, newest first. */
export async function loadOpenAlerts() {
  return loadRows<OpenAlert>((await supabaseServer()).rpc("horse_alerts_open"));
}
