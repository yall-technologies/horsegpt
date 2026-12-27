// horsegpt.system_settings keys of the Messages app. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const MESSAGES_SETTINGS = {
  message_length_max: { table: S, kind: "integer", owner: "messages", min: 100, max: 2000 },
  message_files_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 10 },
  message_file_mb_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 50 },
  voice_note_seconds_max: { table: S, kind: "integer", owner: "messages", min: 10, max: 900 },
  messages_shown_at_once: { table: S, kind: "integer", owner: "messages", min: 10, max: 200 },
  message_refresh_seconds: { table: S, kind: "integer", owner: "messages", min: 2, max: 60 },
  message_edit_minutes: { table: S, kind: "integer", owner: "messages", min: 0, max: 1440 },
  typing_shows_seconds: { table: S, kind: "integer", owner: "messages", min: 2, max: 60 },
  online_shows_minutes: { table: S, kind: "integer", owner: "messages", min: 1, max: 60 },
  pinned_chats_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 50 },
  pinned_messages_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 50 },
  scheduled_messages_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 200 },
  scheduled_days_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 730 },
  scheduled_late_hours: { table: S, kind: "integer", owner: "messages", min: 1, max: 168 },
  poll_options_max: { table: S, kind: "integer", owner: "messages", min: 2, max: 20 },
  request_messages_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 50 },
  new_chat_care_days: { table: S, kind: "integer", owner: "messages", min: 0, max: 60 },
  chat_alert_people_max: { table: S, kind: "integer", owner: "messages", min: 2, max: 5000 },
  page_updates_per_day: { table: S, kind: "integer", owner: "messages", min: 1, max: 50 },
  page_new_chats_per_day: { table: S, kind: "integer", owner: "messages", min: 1, max: 1000 },
  page_saved_replies_max: { table: S, kind: "integer", owner: "messages", min: 1, max: 200 },
  page_auto_reply_hours: { table: S, kind: "integer", owner: "messages", min: 1, max: 720 },
} as const satisfies Record<string, PolicySpec>;
