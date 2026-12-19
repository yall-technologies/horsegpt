import "server-only";
import { call } from "./call";

// Remind me about a message, cancel a scheduled message, or clear a reminder (horsegpt.dm_remind,
// dm_schedule_cancel, dm_reminder_done).
export function laterTool(tool: "remind" | "cancel" | "done", id: string, hours = 0) {
  if (tool === "remind") return call<string>("dm_remind", { p_message: id, p_hours: hours });
  if (tool === "cancel") return call<null>("dm_schedule_cancel", { p_id: id });
  return call<null>("dm_reminder_done", { p_id: id });
}
