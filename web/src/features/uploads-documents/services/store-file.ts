import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { BUCKET, Result, UploadFile, ok } from "../domain/uploads-data-shared";
import { kindOf } from "./kind-of";
import { mimeOf } from "./mime-of";
import { sha256Of } from "./sha256-of";
import { FIELD } from "../config/limits";
import { stripExifGps } from "@features/papertrail";

const safeName = (n: string) => n.replace(/[^\w.-]+/g, "_").slice(-FIELD.name) || "file";


// Stores one file in the member's private folder. Fails plainly when the bucket isn't there yet.
export async function storeFile(userId: string, uploadId: string, n: number, file: File): Promise<Result<UploadFile>> {
  const mime = mimeOf(file.type, file.name);
  if (!mime) return { ok: false, error: `${file.name} isn't a file type I can keep. Send a photo, PDF, video, Word or Excel file.` };
  const sb = await supabaseServer();
  const raw = new Uint8Array(await file.arrayBuffer());
  const bytes = stripExifGps(raw).bytes;
  const path = `${userId}/${uploadId}/${n}-${safeName(file.name)}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
  if (error) {
    const missing = /bucket not found|not found/i.test(error.message);
    return { ok: false, missing, error: missing ? "File storage isn't switched on yet, so nothing was uploaded." : "The file didn't upload. Check your signal and try again." };
  }
  return ok({ name: file.name, kind: kindOf(mime, file.name), size: file.size, path, type: mime, sha256: sha256Of(bytes) });
}
