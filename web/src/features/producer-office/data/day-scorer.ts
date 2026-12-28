import "server-only";
import { db, loaded } from "@core/data/db";

/** How many judges score this class, and each judge's saved score by entry. */
export async function judgeSheet(classId: string): Promise<{ judges: number; scores: Map<string, Record<number, number>>; failed: boolean }> {
  const { sb } = await db();
  const [k, s] = await Promise.all([
    sb.from("classes").select("judges").eq("id", classId).maybeSingle(),
    sb.from("run_scores").select("entry_id,judge_no,score,entries!inner(class_id)").eq("entries.class_id", classId),
  ]);
  const rows = loaded((s.data ?? []) as unknown as { entry_id: string; judge_no: number; score: number | string }[], s.error, "judgeSheet");
  const scores = new Map<string, Record<number, number>>();
  for (const r of rows.rows) scores.set(r.entry_id, { ...scores.get(r.entry_id), [r.judge_no]: Number(r.score) });
  return { judges: Number((k.data as { judges: number } | null)?.judges ?? 1), scores, failed: Boolean(k.error) || rows.failed };
}
