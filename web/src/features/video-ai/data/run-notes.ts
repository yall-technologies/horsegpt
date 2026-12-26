import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { RunNote } from "../domain/run-notes";

const SHOWN = 50;
/** The AI's saved answers about one run, newest first. Only the rider sees all of them; a coach sees their own. */
export async function listRunNotes(runId: string): Promise<Loaded<RunNote>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("video_run_notes").select("id,kind,at_ms,question,answer,model,created_at").eq("run_id", runId).order("created_at", { ascending: false }).limit(SHOWN);
  return loaded(data as RunNote[] | null, error, "listRunNotes");
}

/** How many times this member asked the AI about pictures or runs since a moment: looks and run questions share one daily limit. */
export async function aiAsksSince(since: string): Promise<number> {
  const { sb, userId } = await db();
  if (!userId) return 0;
  const [looks, notes] = await Promise.all([
    sb.from("ai_reviews").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since),
    sb.from("video_run_notes").select("id", { count: "exact", head: true }).eq("asked_by", userId).gte("created_at", since),
  ]);
  return (looks.count ?? 0) + (notes.count ?? 0);
}
