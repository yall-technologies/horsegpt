"use server";
import { supabaseServer } from "@core/supabase/server";

/** Forgets this phone, so no more alerts go to it. */
export async function removePushDevice(endpoint: string): Promise<boolean> {
  const { error } = await (await supabaseServer()).rpc("push_device_remove", { p_endpoint: endpoint });
  return !error;
}
