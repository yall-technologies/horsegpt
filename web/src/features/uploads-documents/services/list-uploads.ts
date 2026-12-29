import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Proposal } from "../domain/extract-core";
import { type FileAs, MyUpload, Result, ReviewRow, UploadRow, batchOf, fail, ok } from "../domain/uploads-data-shared";
import { uploadsWithLines } from "./uploads-with-lines";
import { waitingIfNoAi } from "./waiting-if-no-ai";
import { LIST } from "../config/limits";

export async function listUploads(limit = 30): Promise<Result<Pick<UploadRow, "id" | "files" | "status" | "created_at" | "record_id" | "lines_waiting">[]>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("my_uploads", { p_status: null, p_batch: null });
  if (error) return fail(error, "Uploads");
  const groups = new Map<string, MyUpload[]>();
  for (const r of (data ?? []) as MyUpload[]) {
    const k = r.batch_id ?? r.id;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  // Which batches have a review waiting or were answered "nothing saved" (only a flag of the proposal, not the whole review).
  const batchIds = [...groups.keys()].filter((k) => /^[0-9a-f-]{36}$/i.test(k)).slice(0, LIST.lookupRows);
  const reviews = new Map<string, ReviewRow[]>();
  if (batchIds.length) {
    const rev = await sb.from("uploads").select("id,batch_id,note,member_status,file_as,has:review->proposal->>version").in("batch_id", batchIds).neq("status", "undone");
    for (const r of (rev.data ?? []) as { id: string; batch_id: string; note: string | null; member_status: string | null; file_as: FileAs | null; has: string | null }[])
      reviews.set(r.batch_id, [...(reviews.get(r.batch_id) ?? []), { id: r.id, note: r.note, member_status: r.member_status, file_as: r.file_as, review: r.has ? { proposal: {} as Proposal } : null }]);
  }
  const waiting = await uploadsWithLines((data ?? []) as MyUpload[]);
  return ok(await waitingIfNoAi([...groups.entries()].map(([k, rows]) => ({ ...batchOf(k, rows, reviews.get(k) ?? []), lines_waiting: rows.some((r) => waiting.has(r.id)) })).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit)));
}
