import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { switchesFrom, type Switches } from "./switches-core";

export type { Switches } from "./switches-core";
type Row = { key: string; enabled: boolean };

// Admin on/off switches the app obeys, read once per request:
//   horsegpt.feature_switches (members can read): voice, camera, video, projects, memory ...
//   horsegpt.flags() (members' door to feature_flags): stop_ai, pause_paid_signups ...
// A visitor who has not signed in may not read either one, so the server reads them (on/off only, nothing personal).
// If either read fails, the chat switches stay on and the billing flags stay off (the database still
// enforces pause_paid_signups at checkout, so a failed read can't sell a paused plan).
export const getSwitches = cache(async (): Promise<Switches> => {
  const sb = await supabaseServer();
  const { data: session } = await sb.auth.getClaims();
  const svc = supabaseService();
  const visitor = !session?.claims;
  if (visitor && !svc) return switchesFrom([], []);
  const [sw, fl] = await Promise.all([
    (visitor && svc ? svc : sb).from("feature_switches").select("key,enabled"),
    visitor && svc ? svc.from("feature_flags").select("key,enabled") : sb.rpc("flags"),
  ]);
  if (sw.error) console.error("feature switches read", sw.error.message);
  if (fl.error) console.error("feature flags read", fl.error.message);
  let flags = (fl.data ?? []) as Row[];
  // flags() answers nothing to someone signed in without an active account yet; phone sign-in still has to be known.
  if (svc && !flags.some((r) => r.key === "phone_signin")) {
    const row = await svc.from("feature_flags").select("key,enabled").eq("key", "phone_signin").maybeSingle();
    if (row.data) flags = [...flags, row.data as Row];
  }
  return switchesFrom((sw.data ?? []) as Row[], flags);
});
