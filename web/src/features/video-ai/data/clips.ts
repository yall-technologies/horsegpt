import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";

// One run cut from an event's video. Only events that gave permission and are switched on are listed.
export type ClipRow = {
  id: string; event_name: string; draw_no: number; horse_name: string | null; rider_name: string | null; start_s: number; end_s: number;
  stream_url: string; claim_state: "open" | "waiting" | "claimed"; mine: boolean; fee_cents: number; animal_id: string | null;
};
/** The most clips the database sends at once. */
export const CLIPS_SHOWN = 200;

export async function listClips(words: string | null, mine: boolean): Promise<Loaded<ClipRow>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("video_clip_list", { p_words: words, p_mine: mine });
  return loaded(data as ClipRow[] | null, error, "video_clip_list");
}
