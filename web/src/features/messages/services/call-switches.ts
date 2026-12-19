import "server-only";
import { switchOn } from "./switch-on";

// Which calls Admin Studio has on (each off hides its button; call lines already in chats stay).
export type CallSwitches = { calls: boolean; video: boolean; group: boolean; rooms: boolean; screenShare: boolean };

export async function callSwitches(): Promise<CallSwitches> {
  const [calls, video, group, rooms, screenShare] = await Promise.all([switchOn("messages_calls_on"), switchOn("messages_video_calls_on"),
    switchOn("messages_group_calls_on"), switchOn("messages_audio_rooms_on"), switchOn("messages_screen_share_on")]);
  return { calls, video, group, rooms, screenShare };
}
