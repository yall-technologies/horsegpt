import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** A photo on a record the owner keeps to themselves is theirs alone too; on any other record the horse's team can open it. */
export async function matchFilePrivacy(recordId: string) {
  const sb = await supabaseServer();
  const { data } = await sb.from("care_records").select("file_paths,only_me").eq("id", recordId).maybeSingle();
  const record = data as { file_paths: string[] | null; only_me: boolean } | null;
  if (!record?.file_paths?.length) return;
  const { error } = await sb.from("uploads").update({ visibility: record.only_me ? "private" : "team" }).in("file_path", record.file_paths);
  if (error) console.error("health file privacy", error.message);
}
