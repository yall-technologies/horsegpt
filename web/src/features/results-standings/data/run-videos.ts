import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { getPost, type FeedPost } from "@/lib/data/social";
import { runKey, runName } from "../domain/run-key";

export type RunVideo = Pick<FeedPost, "id" | "author_name" | "author_handle" | "mine" | "audience" | "media" | "more" | "created_at">;

/** The videos on one run that this member may see, newest first. The post decides who sees it. Null when they didn't load. */
export async function runVideos(key: string, most: number): Promise<RunVideo[] | null> {
  const { sb } = await db();
  const { data, error } = await sb.from("result_videos").select("post_id").eq("run_key", key).order("created_at", { ascending: false }).limit(most);
  if (error) { console.error("run videos", error.message); return null; }
  const got = await Promise.all((data as { post_id: string }[]).map((v) => getPost(v.post_id)));
  if (got.some((g) => g.state !== "ok")) return null;
  return got.flatMap((g) => g.rows).map((p) => ({ ...p, media: p.media.filter((m) => m.kind === "video") })).filter((p) => p.media.length);
}

type Line = Parameters<typeof runName>[0];
/** Which of these lines have a video to watch. It never holds up a list: when it can't be read, no line is marked. */
export const linesWithVideo = async <T extends Line>(lines: T[], show?: { src: string; ref: string }): Promise<Set<T>> => {
  const keyed = lines.flatMap((l) => { const n = runName(l, show); return n ? [[l, runKey(n)] as const] : []; });
  if (!keyed.length || !(await readLiveFlag("results_videos"))) return new Set();
  const { sb } = await db();
  const { data, error } = await sb.rpc("result_video_runs", { p_run_keys: [...new Set(keyed.map(([, k]) => k))] });
  if (error) console.error("run video marks", error.message);
  const filmed = new Set(((data ?? []) as { run_key: string }[]).map((r) => r.run_key));
  return new Set(keyed.filter(([, k]) => filmed.has(k)).map(([l]) => l));
};

/** The run a post's video shows, as its page address, or null. */
export const runOfPost = cache(async (post: string): Promise<string | null> => {
  if (!(await readLiveFlag("results_videos"))) return null;
  const { sb } = await db();
  const { data } = await sb.from("result_videos").select("run_token").eq("post_id", post).maybeSingle();
  return data ? `/results/run/${(data as { run_token: string }).run_token}` : null;
});
