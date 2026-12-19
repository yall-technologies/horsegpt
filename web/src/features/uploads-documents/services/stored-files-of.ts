import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Result, UploadFile, fail, ok } from "../domain/uploads-data-shared";
import { kindOf } from "./kind-of";

// The uploads rows (one per file) of an app upload, for linking what it made.
// The stored files of one upload (a batch, or a single file's own id), in the order added, so they can be read again
// after a read failed or timed out. Row security limits this to the member's own files.
export async function storedFilesOf(id: string): Promise<Result<UploadFile[]>> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return ok([]);
  const sb = await supabaseServer();
  const { data, error } = await sb.from("uploads").select("id,file_path,file_name,mime_type,size_bytes,file_sha256,created_at")
    .or(`batch_id.eq.${id},id.eq.${id}`).neq("status", "undone").order("created_at", { ascending: true });
  if (error) return fail(error, "Uploads");
  type Row = { file_path: string; file_name: string | null; mime_type: string; size_bytes: number; file_sha256: string };
  return ok(((data ?? []) as Row[]).map((r) => ({
    name: r.file_name ?? "File", kind: kindOf(r.mime_type, r.file_name ?? ""), size: Number(r.size_bytes), path: r.file_path,
    type: r.mime_type, sha256: r.file_sha256,
  })));
}
