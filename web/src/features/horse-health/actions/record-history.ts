"use server";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { dayTimeWords } from "../domain/day-time";
import { getTz } from "@core/config/tz";
import { healthNumbers } from "../data/numbers";
import { recordChanges } from "../data/history";
import { changeSteps, type ChangeLine, type RecordCopy } from "../domain/history";

export type HistoryStep = { id: string; who: string; when: string; lines: ChangeLine[] };
export type HistoryAnswer = { ok: true; steps: HistoryStep[] } | { ok: false; message: string };

/** One record's changes, read when somebody opens History. */
export async function recordHistoryAction(recordId: string): Promise<HistoryAnswer> {
  const sb = await supabaseServer();
  const { health_records_shown: most } = await healthNumbers();
  const [now, changes] = await Promise.all([
    loadRows<RecordCopy>(sb.from("care_records").select("occurred_on,title,kind,next_due_on,expires_on,only_me,file_paths,details").eq("id", recordId)),
    recordChanges(recordId, most),
  ]);
  const record = now.rows[0];
  if (!record || changes.state !== "ok") return { ok: false, message: "The history didn't load. Check your signal and try again." };
  const tz = await getTz();
  return { ok: true, steps: changeSteps(changes.rows, record).map(({ row, lines }) => ({ id: row.id, who: row.who ?? "Someone on the team", when: dayTimeWords(row.changed_at, tz), lines })) };
}
