import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Today and reminders (DaySheet): what this app owns and touches. Checked by scripts/manifest_check.py in the gate.
// Live values (due windows, reminder lead times, daily and barn caps) are rows in the database, changed on the admin panel.
export const manifest = {
  id: "today-reminders",
  name: "Today and reminders",
  status: "rebuilt",
  owns: ["calendar_complete", "calendar_event_animals", "calendar_events", "calendar_range", "calendar_set_reminders", "calendar_stamp", "event_reminders", "my_alert_dates", "my_reminders", "reminder_dismiss", "reminders_email_batch", "reminders_mark_sent", "svc_email_begin", "svc_reminder_emails", "svc_reminder_email_result", "svc_notice_emails", "svc_notice_email_result", "calendar_alerts_set", "calendar_catch_up", "calendar_item", "calendar_save", "day_summaries", "day_summary_finish", "day_summary_start", "member_alert_times", "my_alert_times", "reminder_snooze"],
  reads: ["barn_team", "breedings", "care_records", "checklist_ticks", "checklists", "my_barns", "prompts", "system_settings"],
  routes: ["/api/cron/reminders", "/calendar", "/calendar/[id]", "/reminders", "/today"],
  aiTools: [],
  switches: ["app_today_reminders"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["task_schedule_trip"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["today_task"],
  store: STORE["today-reminders"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
