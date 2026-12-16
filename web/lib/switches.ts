import "server-only";
import { cache } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { switchesFrom, type Switches } from "@/lib/switches-core";

export type { Switches } from "@/lib/switches-core";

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
  return switchesFrom((sw.data ?? []) as { key: string; enabled: boolean }[], (fl.data ?? []) as { key: string; enabled: boolean }[]);
});
