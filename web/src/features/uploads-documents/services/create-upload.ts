import { limitIn } from "@core/policy";
import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { BUCKET, Result, UploadFile, fail, ok } from "../domain/uploads-data-shared";

export type Registered = { name: string; uploadId: string; duplicate: boolean; firstAddedAt: string };


// Registers each stored file (upload_create), grouped under the app's upload id as the batch. A file added before
// comes back as duplicate (the earlier row); the new copy is taken out of storage again.
export async function createUpload(batchId: string, files: UploadFile[], source = "chat"): Promise<Result<Registered[]>> {
  const sb = await supabaseServer();
  const out: Registered[] = [];
  for (const f of files) {
    const { data, error } = await sb.rpc("upload_create", {
      p_file_path: f.path, p_mime: f.type, p_size: f.size, p_sha256: f.sha256, p_file_name: f.name.slice(0, 200),
      p_kind_hint: null, p_animal_id: null, p_visibility: "private", p_batch_id: batchId, p_source: source,
    });
    if (error) {
      if (/HG_UPLOAD_LIMIT/.test(error.message ?? "")) return { ok: false, error: `That's ${limitIn(error.message) ?? "all your"} files today, the daily limit. Add the rest tomorrow.` };
      if (/HG_NO_ROOM/.test(error.message ?? "")) return { ok: false, error: "Your file storage is full. Empty the trash in Uploads, or pick a bigger plan." };
      return fail(error, "Saving uploads");
    }
    const row = (Array.isArray(data) ? data[0] : data) as { upload_id: string; duplicate: boolean; first_added_at: string };
    if (row.duplicate && f.path) await sb.storage.from(BUCKET).remove([f.path]);
    out.push({ name: f.name, uploadId: row.upload_id, duplicate: row.duplicate, firstAddedAt: row.first_added_at });
  }
  return ok(out);
}
