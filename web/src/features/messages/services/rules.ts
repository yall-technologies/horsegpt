import "server-only";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { mutePlacesOn } from "@features/trust-safety/server";
import type { ChatRules } from "../domain/types";

/** Admin's numbers and switches for a chat. A missing number stops the page instead of guessing one. */
export async function chatRules(): Promise<ChatRules> {
  const [n, voice, polls, later, mute] = await Promise.all([
    liveNumbers(["message_length_max", "message_files_max", "message_file_mb_max", "voice_note_seconds_max", "messages_shown_at_once", "message_refresh_seconds",
      "message_edit_minutes", "poll_options_max", "scheduled_days_max", "new_chat_care_days"]),
    readLiveFlag("message_voice_notes"), readLiveFlag("message_polls"), readLiveFlag("message_schedule"), mutePlacesOn(),
  ]);
  return {
    length: n.message_length_max, files: n.message_files_max, fileMb: n.message_file_mb_max, voiceSeconds: n.voice_note_seconds_max, shown: n.messages_shown_at_once,
    refreshSeconds: n.message_refresh_seconds, editMinutes: n.message_edit_minutes, pollChoices: n.poll_options_max, laterDays: n.scheduled_days_max, careDays: n.new_chat_care_days,
    voice, polls, later, mute,
  };
}
