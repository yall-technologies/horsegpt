import "server-only";
import { supabaseService } from "@core/supabase/service";
import { iceServers } from "../domain/call";

// The network helpers a call uses: Admin's path helpers and, once Kinnon has said go, the relay (addresses from the
// admin panel, its sign-in from the server's environment, never stored in the database or shown in logs).
export async function callConfig(): Promise<{ urls: string[]; username?: string; credential?: string }[]> {
  try {
    const sb = supabaseService();
    if (!sb) return [];
    const { data } = await sb.from("system_settings").select("key, value").in("key", ["messages_call_ice_servers", "messages_call_relay_urls"]);
    const text = (k: string) => {
      const v = (data as { key: string; value: unknown }[] | null)?.find((r) => r.key === k)?.value;
      return typeof v === "string" ? v : "";
    };
    return iceServers(text("messages_call_ice_servers"), text("messages_call_relay_urls"), process.env.CALL_RELAY_USERNAME, process.env.CALL_RELAY_CREDENTIAL);
  } catch {
    return [];
  }
}
