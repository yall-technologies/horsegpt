"use client";
import { withoutLocation } from "@core/photos/strip-location";
import type { FileStore, SendTrouble } from "@core/storage/types";

// Ride videos go straight from the phone to the member's private folder in the "care-files" bucket (limit raised
// to 500 MB by migration 20261217133000), with progress. The server never handles the file.
export const VIDEO_LIMIT_BYTES = 500 * 1024 * 1024;
export const VIDEO_LIMIT_WORDS = "500 MB";

const NOT_SENT: Record<SendTrouble, string> = {
  signed_out: "Sign in again to share.",
  too_big: `That video is too big to send (the limit is ${VIDEO_LIMIT_WORDS}). Trim it and try again.`,
  no_place: "Video storage isn't switched on yet. Nothing was shared.",
  stopped: "The video didn't upload. Check your signal and try again.",
  failed: "The video didn't upload. Check your signal and try again.",
};

export async function uploadVideo(sb: { storage: FileStore }, path: string, file: File, say: (m: string) => void): Promise<void> {
  const trouble = await sb.storage.from("care-files").uploadWithProgress(path, await withoutLocation(file), {
    contentType: file.type || "video/mp4",
    onProgress: (share) => say(`Uploading the video… ${Math.round(share * 100)}%`),
  });
  if (trouble) throw new Error(NOT_SENT[trouble]);
}
