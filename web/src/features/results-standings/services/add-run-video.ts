import "server-only";
import { db } from "@core/data/db";
import type { RunToFilm } from "../data/run-to-film";

/** Puts the video on one of my posts on a published run. Returns what to tell the member when it can't, or null when it worked. */
export async function addRunVideo(post: string, run: RunToFilm): Promise<string | null> {
  const { sb } = await db();
  const { error } = await sb.rpc("result_video_add", { p_post: post, p_run_key: run.key, p_run_token: run.token });
  if (!error) return null;
  if (error.message.includes("HG_RATE_LIMIT")) return "You have as many videos on this run as one member can add. Take one off first.";
  console.error("run video", error.message);
  return "The video didn't go on the run. Try again in a minute.";
}
