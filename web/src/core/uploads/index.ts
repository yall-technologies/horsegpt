"use client";
// Uploads door: one way to put a big file in the member's own storage folder.
import type { supabaseBrowser } from "@core/supabase/client";
import { MS_PER_MINUTE } from "../config/units";
import { uploadMemory } from "./memory";
import { PIECE_BYTES, UploadError, sendInPieces } from "./pieces";
import { pauseOrSignal, xhrSend } from "./send";

export { UploadError } from "./pieces";
export { progressWords, uploadProblem } from "./words";

const USUAL_MINUTES = 10;
type Client = ReturnType<typeof supabaseBrowser>;

async function patienceMs(sb: Client): Promise<number> {
  const { data } = await sb.rpc("upload_wait_minutes");
  const minutes = Number(data);
  return (minutes > 0 ? minutes : USUAL_MINUTES) * MS_PER_MINUTE;
}

/**
 * Uploads one file and returns the path it was stored at. A big one goes in pieces and carries on after a lost signal,
 * also when the member leaves the page and picks the same file again within a day (then at the earlier path).
 * Set keepPath when the path has to be exactly the one given.
 */
export async function uploadFile(sb: Client, o: {
  bucket: string; path: string; file: Blob; type: string; upsert?: boolean; keepPath?: boolean;
  onProgress?: (part: number, waiting: boolean) => void; signal?: AbortSignal;
}): Promise<string> {
  const { bucket, path, file, type, upsert = false } = o;
  const session = async () => {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new UploadError("signed-out");
    return data.session;
  };
  const { user } = await session();
  if (file.size <= PIECE_BYTES) {
    const { error } = await sb.storage.from(bucket).upload(path, file, { contentType: type, upsert });
    if (error) throw new UploadError(/bucket not found/i.test(error.message) ? "no-storage" : "refused");
    o.onProgress?.(1, false);
    return path;
  }
  const named = file instanceof File ? [file.name, file.lastModified] : [path];
  return sendInPieces({
    file, bucket, path, type, upsert, signal: o.signal, onProgress: o.onProgress, send: xhrSend, pause: pauseOrSignal,
    endpoint: `${process.env.NEXT_PUBLIC_SUPABASE_URL!}/storage/v1/upload/resumable`,
    headers: async () => ({ Authorization: `Bearer ${(await session()).access_token}`, apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! }),
    memory: await uploadMemory([user.id, bucket, file.size, type, ...named], o.keepPath ? path : undefined),
    patienceMs: await patienceMs(sb),
  });
}
