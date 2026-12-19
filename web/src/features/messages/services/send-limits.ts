import "server-only";
import { liveNumbers } from "@core/policy/live";

// The send box's limits and sizes, from the admin panel (system_settings). No copy in code.
export type SendLimits = { voiceSeconds: number; fileMb: number; videoNoteSeconds: number; photoPx: number; previewPx: number };

export async function sendLimits(): Promise<SendLimits> {
  const s = await liveNumbers(["messages_voice_max_seconds", "messages_file_max_mb", "messages_video_note_max_seconds",
    "messages_standard_photo_px", "messages_preview_px"] as const);
  return { voiceSeconds: s.messages_voice_max_seconds, fileMb: s.messages_file_max_mb, videoNoteSeconds: s.messages_video_note_max_seconds,
    photoPx: s.messages_standard_photo_px, previewPx: s.messages_preview_px };
}
