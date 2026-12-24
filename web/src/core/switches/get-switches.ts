import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { switchesFrom, type Switches } from "./switches-core";

export type { Switches } from "./switches-core";

// Admin on/off switches the app obeys, read once per request:
//   horsegpt.feature_switches (members can read): voice, camera, video, projects, memory ...
//   horsegpt.flags() (members' door to feature_flags): stop_ai, pause_paid_signups ...
// If either read fails, the chat switches stay on and the billing flags stay off (the database still
// enforces pause_paid_signups at checkout, so a failed read can't sell a paused plan).
export const getSwitches = cache(async (): Promise<Switches> => {
  const sb = await supabaseServer();
  const [sw, fl] = await Promise.all([
    sb.from("feature_switches").select("key,enabled"),
    sb.rpc("flags"),
  ]);
  if (sw.error) console.error("feature switches read", sw.error.message);
  if (fl.error) console.error("feature flags read", fl.error.message);
  let flags = (fl.data ?? []) as { key: string; enabled: boolean }[];
  // When the read itself failed, asking the same database again only makes the member wait longer.
  if (!fl.error && !flags.some((r) => r.key === "phone_signin")) {
    const svc = supabaseService();
    const row = svc ? await svc.from("feature_flags").select("key, enabled").eq("key", "phone_signin").maybeSingle() : { data: null };
    if (row.data) flags = [...flags, row.data as { key: string; enabled: boolean }];
  }
  return switchesFrom((sw.data ?? []) as { key: string; enabled: boolean }[], flags);
});
