"use client";
import { saveRunVideoAction } from "../actions/save-run";
import type { NewRun } from "../domain/run-types";
import { extractFrames, uploadVideo } from "./media";
import { uploadSmall } from "./upload-small";

export type RunFacts = Omit<NewRun, "client_ref" | "video_path" | "poster_path">;

/** The picture on a run's card, taken from its own video at a moment. A run saves without one when the phone can't make it. */
async function poster(file: Blob, atMs: number): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const [still] = await extractFrames(url, [atMs]);
    if (!still) return null;
    const bytes = Uint8Array.from(atob(still.data), (c) => c.charCodeAt(0));
    return await uploadSmall(new Blob([bytes], { type: "image/jpeg" }), "video", "jpg");
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Sends the video to the member's own folder, then saves the run. ref keeps a second try from saving it twice. Answers with the run's page id. */
export async function sendRun(file: File, facts: RunFacts, ref: string, onProgress: (part: number) => void, signal?: AbortSignal): Promise<string> {
  const video_path = await uploadVideo(file, onProgress, signal);
  const poster_path = await poster(file, facts.start_ms ?? 0);
  const saved = await saveRunVideoAction({ ...facts, client_ref: ref, video_path, poster_path });
  if (!saved.ok) throw new Error(saved.error);
  return saved.value;
}
