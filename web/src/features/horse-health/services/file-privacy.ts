import "server-only";
import { supabaseServer } from "@core/supabase/server";

const NOT_MATCHED = "We couldn't check who can open its photos. Save it again before you count on it.";

/** A photo on a record the owner keeps to themselves is theirs alone too; on any other record the horse's team can open it. Empty when that is so, or the words to show when it isn't. */
export async function matchFilePrivacy(recordId: string): Promise<string> {
  const sb = await supabaseServer();
  const { data, error: unread } = await sb.from("care_records").select("file_paths,only_me").eq("id", recordId).maybeSingle();
  const record = data as { file_paths: string[] | null; only_me: boolean } | null;
  if (unread || !record) { console.error("health file privacy", unread?.message ?? "no record"); return NOT_MATCHED; }
  const paths = [...new Set(record.file_paths ?? [])];
  if (!paths.length) return "";
  const { data: matched, error } = await sb.from("uploads").update({ visibility: record.only_me ? "private" : "team" }).in("file_path", paths).select("file_path");
  if (error) console.error("health file privacy", error.message);
  // Counts only the rows that came back.
  const done = new Set((matched as { file_path: string }[] | null)?.map((m) => m.file_path));
  return error || (record.only_me && paths.some((p) => !done.has(p))) ? NOT_MATCHED : "";
}
