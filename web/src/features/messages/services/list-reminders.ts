import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type Reminder = { id: string; message_id: string; thread_id: string; body: string; remind_at: string };

// My reminders that haven't fired yet (horsegpt.dm_reminders_mine).
export async function listReminders() {
  const sb = await supabaseServer();
  return loadRows<Reminder>(sb.rpc("dm_reminders_mine"));
}
