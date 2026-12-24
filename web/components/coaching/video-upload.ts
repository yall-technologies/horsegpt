"use client";
// Ride videos go straight from the phone to the member's private folder in the "care-files" bucket (limit raised
// to 500 MB by migration 20261217133000), with progress. The server never handles the file.
import type { supabaseBrowser } from "@core/supabase/client";
import { progressWords, uploadFile, uploadProblem } from "@core/uploads";

export const VIDEO_LIMIT_BYTES = 500 * 1024 * 1024;
export const VIDEO_LIMIT_WORDS = "500 MB";

/** Returns where the video was stored: the earlier place when an upload that lost its signal is carried on. */
export async function uploadVideo(sb: ReturnType<typeof supabaseBrowser>, path: string, file: File, say: (m: string) => void): Promise<string> {
  try {
    return await uploadFile(sb, { bucket: "care-files", path, file, type: file.type || "video/mp4", onProgress: (part, waiting) => say(progressWords("the video", part, waiting)) });
  } catch (e) {
    throw new Error(uploadProblem(e, "the video", "Video storage isn't switched on yet. Nothing was shared."));
  }
}
