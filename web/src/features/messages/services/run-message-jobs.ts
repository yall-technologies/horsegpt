import "server-only";
import { supabaseService } from "@core/supabase/service";
import { runPageAssistant } from "./run-page-assistant";

export type JobResult = { sent: number; paused: number; reminders: number; checkins: number; missedCalls: number; assistant: number; disappeared: number } | { error: string };

// The every-minute job: sends due scheduled messages (each once), fires due reminders, alerts missed Check Ins and ends
// live locations whose time is up (their points deleted), removes disappearing messages whose timer is up (kept and
// reported ones stay), ends calls nobody answered in time, and lets page
// assistants answer customers no one on the team has answered yet. Service role only.
export async function runMessageJobs(): Promise<JobResult> {
  const svc = supabaseService();
  if (!svc) return { error: "Server settings are missing" };
  const [s, r, c, l, k, d] = await Promise.all([svc.rpc("dm_scheduled_run", {}), svc.rpc("dm_reminders_run", {}),
    svc.rpc("checkins_run", {}), svc.rpc("dm_locations_run", {}), svc.rpc("calls_ring_run", {}), svc.rpc("dm_disappear_run", {})]);
  if (s.error || r.error || c.error || l.error || k.error || d.error) return { error: "Could not run the message jobs" };
  const assistant = await runPageAssistant();
  const row = (Array.isArray(s.data) ? s.data[0] : null) as { sent: number; paused: number } | null;
  return { sent: row?.sent ?? 0, paused: row?.paused ?? 0, reminders: typeof r.data === "number" ? r.data : 0,
    checkins: typeof c.data === "number" ? c.data : 0, missedCalls: typeof k.data === "number" ? k.data : 0, assistant,
    disappeared: typeof d.data === "number" ? d.data : 0 };
}
