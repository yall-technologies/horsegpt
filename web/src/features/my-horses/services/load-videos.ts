import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { VideoRef } from "@/lib/learn-core";
import type { HorseVideo } from "../domain/horse-video";

type Row = { id: string; on_date: string; what: string | null; rider_id: string };
type Link = { id: string; filmed_on: string; what: string; provider: VideoRef["provider"]; video_key: string; result_id: string | null };
type Tie = { training_log_id: string; result_id: string };

/** Videos of one horse that I may watch, uploaded and linked, newest first, each with the result it shows if one is picked. */
export async function loadVideos(animalId: string): Promise<Loaded<HorseVideo>> {
  const [sb, me] = await Promise.all([supabaseServer(), getMe()]);
  const [logs, ties, links] = await Promise.all([
    loadRows<Row>(sb.from("training_logs").select("id,on_date,what,rider_id").eq("animal_id", animalId).not("video_path", "is", null)
      .order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIST.videos)),
    loadRows<Tie>(sb.from("horse_result_videos").select("training_log_id,result_id").eq("animal_id", animalId).limit(LIST.videos)),
    loadRows<Link>(sb.from("horse_video_links").select("id,filmed_on,what,provider,video_key,result_id").eq("animal_id", animalId).order("filmed_on", { ascending: false }).limit(LIST.videos)),
  ]);
  const on = new Map(ties.rows.map((t) => [t.training_log_id, t.result_id]));
  const rows: HorseVideo[] = [
    ...logs.rows.map((v) => ({ id: v.id, day: v.on_date, what: v.what ?? "Ride video", mine: v.rider_id === me?.userId, result_id: on.get(v.id) ?? null, link: null })),
    ...links.rows.map((v) => ({ id: v.id, day: v.filmed_on, what: v.what, mine: false, result_id: v.result_id, link: { provider: v.provider, key: v.video_key } })),
  ];
  return { state: [logs, ties, links].some((x) => x.state === "error") ? "error" : logs.state, rows: rows.sort((a, b) => b.day.localeCompare(a.day)) };
}
