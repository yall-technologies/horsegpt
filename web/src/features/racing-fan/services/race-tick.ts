import "server-only";
import { supabaseService } from "@core/supabase/service";

/** Runs with the reminders timed job: brings show classes up to date with the show's own results, and sends "about to start" notices when Admin has them on. */
export async function raceTick(): Promise<{ ok: boolean }> {
  const svc = supabaseService();
  if (!svc) return { ok: false };
  const { error } = await svc.rpc("svc_race_tick");
  if (error) console.error("race tick", error.message);
  return { ok: !error };
}
