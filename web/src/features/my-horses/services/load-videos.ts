import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { HorseVideo } from "../domain/horse-video";

type Row = { id: string; on_date: string; what: string | null; rider_id: string };
type Tie = { training_log_id: string; result_id: string };

/** Ride videos of one horse that I may watch, newest first, each with the result it shows if one is picked. */
export async function loadVideos(animalId: string): Promise<Loaded<HorseVideo>> {
  const [sb, me] = await Promise.all([supabaseServer(), getMe()]);
  const [logs, ties] = await Promise.all([
    loadRows<Row>(sb.from("training_logs").select("id,on_date,what,rider_id").eq("animal_id", animalId).not("video_path", "is", null)
      .order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIST.videos)),
    loadRows<Tie>(sb.from("horse_result_videos").select("training_log_id,result_id").eq("animal_id", animalId).limit(LIST.videos)),
  ]);
  const on = new Map(ties.rows.map((t) => [t.training_log_id, t.result_id]));
  return { ...logs, state: ties.state === "error" ? "error" : logs.state, rows: logs.rows.map((v) => ({ id: v.id, day: v.on_date, what: v.what ?? "Ride video", mine: v.rider_id === me?.userId, result_id: on.get(v.id) ?? null })) };
}
