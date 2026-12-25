"use server";
import { supabaseServer } from "@core/supabase/server";

/** Remembers this phone for alerts. Says whether it was saved. */
export async function savePushDevice(d: { endpoint: string; p256dh: string; auth: string; label: string }): Promise<boolean> {
  const { error } = await (await supabaseServer()).rpc("push_device_save", { p_endpoint: d.endpoint, p_p256dh: d.p256dh, p_auth: d.auth, p_label: d.label });
  return !error;
}
