import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { backInLine } from "./back-in-line";
import { readQueueLater } from "./read-queue-later";
import { uploadAt } from "./upload-at";

/** A paper scanned as a Coggins that isn't one: it stops being listed as a Coggins and is read as any other paper, for the member to check.
 *  True only when it really is in line for that. */
export async function keepAsOther(owner: string, path: string): Promise<boolean> {
  const id = await uploadAt(owner, path);
  if (!id) return false;
  const { error } = await (await supabaseServer()).from("uploads").update({ kind_hint: "other", title: null }).eq("id", id);
  if (error) { console.error("[uploads] as other:", error.message); return false; }
  if (!(await backInLine(owner, [id]))) return false;
  await readQueueLater();
  return true;
}
