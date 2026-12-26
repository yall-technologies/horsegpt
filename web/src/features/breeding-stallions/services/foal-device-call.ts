import "server-only";
import { supabaseService } from "@core/supabase/service";

/** A foaling alarm or camera saying it is alive, or that she is foaling. The code itself is never logged. */
export async function foalDeviceCall(token: string, alarm: boolean): Promise<void> {
  try {
    const sb = supabaseService();
    if (!sb) { console.error("[foal alarm] the server key is not set, so a device call was not saved"); return; }
    const { error } = await sb.rpc("foal_device_call", { p_token: token, p_alarm: alarm });
    if (error) console.error("[foal alarm]", error.code ?? "a device call was not saved");
  } catch { console.error("[foal alarm] the database didn't answer a device call"); }
}
