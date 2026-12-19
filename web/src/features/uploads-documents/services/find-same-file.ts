import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Result, fail, ok } from "../domain/uploads-data-shared";

// Same file added before? Returns the earlier upload so the member is told instead of getting duplicates.
export async function findSameFile(sha256: string): Promise<Result<{ id: string; created_at: string } | null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("upload_find_duplicate", { p_sha256: sha256 });
  if (error) return fail(error, "Uploads");
  const row = ((data ?? []) as { upload_id: string; first_added_at: string; status: string }[]).find((r) => r.status !== "undone");
  return ok(row ? { id: row.upload_id, created_at: row.first_added_at } : null);
}
