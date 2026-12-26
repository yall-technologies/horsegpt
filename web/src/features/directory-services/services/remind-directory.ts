import "server-only";
import type { supabaseService } from "@core/supabase/service";

/** Once a day: "time to book again" and "a paper is about to run out". Safe to run twice: each one is told once. */
export async function remindDirectory(svc: NonNullable<ReturnType<typeof supabaseService>>): Promise<number | null> {
  const { data, error } = await svc.rpc("run_directory_reminders");
  return error ? null : Number(data ?? 0);
}
