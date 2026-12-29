import { limitIn } from "@core/policy";
import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { BUCKET, Result, UploadFile, fail, ok } from "../domain/uploads-data-shared";

export type Registered = { name: string; uploadId: string; duplicate: boolean; firstAddedAt: string };


type Row = { ord: number; upload_id: string | null; duplicate: boolean; first_added_at: string; first_path: string | null; problem: string | null };

// Registers the stored files in one call (upload_create_many), grouped under the app's upload id as the batch. A file added
// before comes back as duplicate (the earlier row); the new copy is taken out of storage again. It stops at the first file
// that is refused; the ones before it stay saved.
export async function createUpload(batchId: string, files: UploadFile[], source = "chat"): Promise<Result<Registered[]>> {
  if (!files.length) return ok([]);
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("upload_create_many", {
    p_files: files.map((f) => ({ path: f.path, mime: f.type, size: f.size, sha256: f.sha256, name: f.name.slice(0, 200) })),
    p_batch_id: batchId, p_source: source,
  });
  if (error) return fail(error, "Saving uploads");
  const out: Registered[] = [];
  const copies: string[] = [];
  let problem: string | null = null;
  for (const row of (data ?? []) as Row[]) {
    const f = files[row.ord - 1];
    if (!f || !row.upload_id) { problem = row.problem ?? "a file was refused"; continue; }
    if (row.duplicate && f.path && f.path !== row.first_path) copies.push(f.path);
    out.push({ name: f.name, uploadId: row.upload_id, duplicate: row.duplicate, firstAddedAt: row.first_added_at });
  }
  if (copies.length) await sb.storage.from(BUCKET).remove(copies);
  if (problem !== null) {
    if (/HG_UPLOAD_LIMIT/.test(problem)) return { ok: false, error: `That's ${limitIn(problem) ?? "all your"} files today, the daily limit. Add the rest tomorrow.` };
    return fail({ message: problem }, "Saving uploads");
  }
  return ok(out);
}
