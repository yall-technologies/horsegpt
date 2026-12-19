import "server-only";
import { db } from "@core/data/db";

// Extra photos, screenshots and PDFs on a record (horsegpt.record_files). Files live in the member's own folder of the private "records" bucket.
export type RecordFile = { id: string; source_id: string; file_path: string; file_name: string | null; mime_type: string | null };


export async function recordFilesFor(source: "expense" | "ride" | "feed_post" | "other", ids: string[]): Promise<Map<string, RecordFile[]>> {
  const map = new Map<string, RecordFile[]>();
  const { sb, userId } = await db();
  if (!userId || !ids.length) return map;
  const { data } = await sb.from("record_files").select("id,source_id,file_path,file_name,mime_type").eq("source_kind", source).in("source_id", ids.slice(0, 500));
  for (const r of (data ?? []) as RecordFile[]) map.set(r.source_id, [...(map.get(r.source_id) ?? []), r]);
  return map;
}
