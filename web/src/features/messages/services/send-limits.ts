import "server-only";
import { liveNumbers } from "@core/policy/live";

// The send box's limits, from the admin panel (system_settings). No copy in code.
export type SendLimits = { voiceSeconds: number; fileMb: number };

export async function sendLimits(): Promise<SendLimits> {
  const s = await liveNumbers(["messages_voice_max_seconds", "messages_file_max_mb"] as const);
  return { voiceSeconds: s.messages_voice_max_seconds, fileMb: s.messages_file_max_mb };
}
