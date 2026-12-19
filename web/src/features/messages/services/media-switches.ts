import "server-only";
import { switchOn, type MessagesSwitch } from "./switch-on";

// Which media pieces Admin Studio has on (each off hides its button; what was already sent stays readable).
const KEYS = {
  hd: "messages_hd_media_on", lowData: "messages_low_data_on", livePhotos: "messages_live_photos_on", videoNotes: "messages_video_notes_on",
  voiceTrim: "messages_voice_trim_on", speed: "messages_playback_speed_on", alt: "messages_alt_text_on", albums: "messages_albums_on",
  mediaTab: "messages_media_tab_on", photoSearch: "messages_photo_search_on", scanning: "messages_scanning_on", stickers: "messages_stickers_on",
} as const satisfies Record<string, MessagesSwitch>;
export type MediaSwitches = Record<keyof typeof KEYS, boolean>;

export async function mediaSwitches(): Promise<MediaSwitches> {
  const names = Object.keys(KEYS) as (keyof typeof KEYS)[];
  const values = await Promise.all(names.map((n) => switchOn(KEYS[n])));
  return Object.fromEntries(names.map((n, i) => [n, values[i] ?? true])) as MediaSwitches;
}
