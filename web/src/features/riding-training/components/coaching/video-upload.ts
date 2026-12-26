"use client";
import { withoutLocation } from "@core/photos/strip-location";
import { BYTES_PER_MIB } from "@core/config/units";

const VIDEO_LIMIT_MIB = 500;
const FIRST_NOT_OK = 300;

// Ride videos go straight from the phone to the member's private folder in the "care-files" bucket (limit raised
// to 500 MB by migration 20261217133000), with progress. The server never handles the file.
export const VIDEO_LIMIT_BYTES = VIDEO_LIMIT_MIB * BYTES_PER_MIB;
export const VIDEO_LIMIT_WORDS = "500 MB";

export async function uploadVideo(sb: { auth: { getSession: () => Promise<{ data: { session: { access_token: string } | null } }> } }, path: string, file: File, say: (m: string) => void): Promise<void> {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in again to share.");
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const clean = await withoutLocation(file);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${base}/storage/v1/object/care-files/${path.split("/").map(encodeURIComponent).join("/")}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("Content-Type", file.type || "video/mp4");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) say(`Uploading the video… ${Math.round((e.loaded / e.total) * 100)}%`); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < FIRST_NOT_OK) { resolve(); return; }
      reject(new Error(xhr.status === 413 ? `That video is too big to send (the limit is ${VIDEO_LIMIT_WORDS}). Trim it and try again.`
        : /not found/i.test(xhr.responseText) ? "Video storage isn't switched on yet. Nothing was shared." : "The video didn't upload. Check your signal and try again."));
    };
    xhr.onerror = () => reject(new Error("The video didn't upload. Check your signal and try again."));
    xhr.send(clean);
  });
}
