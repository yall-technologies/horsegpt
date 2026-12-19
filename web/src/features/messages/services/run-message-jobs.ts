import "server-only";
import { supabaseService } from "@core/supabase/service";

export type JobResult = { sent: number; paused: number; reminders: number } | { error: string };

// The every-minute job: sends due scheduled messages (each once) and fires due reminders. Service role only.
export async function runMessageJobs(): Promise<JobResult> {
  const svc = supabaseService();
  if (!svc) return { error: "Server settings are missing" };
  const [s, r] = await Promise.all([svc.rpc("dm_scheduled_run", {}), svc.rpc("dm_reminders_run", {})]);
  if (s.error || r.error) return { error: "Could not run the message jobs" };
  const row = (Array.isArray(s.data) ? s.data[0] : null) as { sent: number; paused: number } | null;
  return { sent: row?.sent ?? 0, paused: row?.paused ?? 0, reminders: typeof r.data === "number" ? r.data : 0 };
}
