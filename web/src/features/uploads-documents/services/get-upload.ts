import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { MyUpload, Result, ReviewRow, UploadRow, batchOf, fail, ok } from "../domain/uploads-data-shared";
import { waitingIfNoAi } from "./waiting-if-no-ai";

export async function getUpload(id: string): Promise<Result<UploadRow | null>> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return ok(null);
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_uploads", { p_status: null, p_batch: id });
  if (error) return fail(error, "Uploads");
  let rows = (data ?? []) as MyUpload[];
  if (!rows.length) {
    const all = await sb.rpc("my_uploads", { p_status: null, p_batch: null });
    if (all.error) return fail(all.error, "Uploads");
    rows = ((all.data ?? []) as MyUpload[]).filter((r) => r.id === id);
  }
  if (!rows.length) return ok(null);
  const rev = await sb.from("uploads").select("id,note,review,member_status,file_as,retake_tip").eq("batch_id", id).neq("status", "undone");
  const [up] = await waitingIfNoAi([batchOf(id, rows, (rev.data ?? []) as ReviewRow[])]);
  return ok(up ?? null);
}
