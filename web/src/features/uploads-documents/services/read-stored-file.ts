import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { BUCKET, Result, ok } from "../domain/uploads-data-shared";

// Reads back a stored file (for a file sent straight to storage from the phone, too big for one request).
export async function readStoredFile(path: string): Promise<Result<Uint8Array>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.storage.from(BUCKET).download(path);
  if (error || !data) return { ok: false, error: "That file couldn't be read back from storage.", missing: /not found/i.test(error?.message ?? "") };
  return ok(new Uint8Array(await data.arrayBuffer()));
}
