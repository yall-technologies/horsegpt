import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { KEPT_FILTER } from "../domain/paper-lines";
import type { MyUpload } from "../domain/uploads-data-shared";
import { LIST } from "../config/limits";

/** Of these files, the ones with read lines nobody checked yet. */
export async function uploadsWithLines(rows: MyUpload[]): Promise<Set<string>> {
  const ids = rows.filter((r) => r.status === "needs_review" && r.animal_id).map((r) => r.id).slice(0, LIST.lookupRows);
  if (!ids.length) return new Set();
  const sb = await supabaseServer();
  const { data } = await sb.from("upload_fields").select("upload_id").in("upload_id", ids).eq("decision", "pending").or(KEPT_FILTER).limit(LIST.myHorses);
  return new Set(((data ?? []) as { upload_id: string }[]).map((r) => r.upload_id));
}
