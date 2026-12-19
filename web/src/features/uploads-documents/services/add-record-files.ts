import "server-only";
import { db } from "@core/data/db";
import { FIELD, LIST } from "../config/limits";

export async function addRecordFiles(source: "expense" | "ride" | "feed_post" | "other", sourceId: string, files: { path: string; name: string; mime: string; size: number }[]): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId || !files.length) return !files.length;
  const rows = files.filter((f) => f.path.startsWith(`${userId}/`)).slice(0, LIST.recordFiles)
    .map((f) => ({ owner_id: userId, source_kind: source, source_id: sourceId, file_path: f.path.slice(0, 400), file_name: f.name.slice(0, 200), mime_type: f.mime.slice(0, FIELD.line), size_bytes: Math.max(0, Math.round(f.size)) }));
  if (!rows.length) return false;
  const { error } = await sb.from("record_files").insert(rows);
  return !error;
}
