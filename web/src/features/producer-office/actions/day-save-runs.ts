"use server";
import { revalidatePath } from "next/cache";
import { eventForOffice, saveRun } from "@/lib/data/producer";
import { NO_TIME_CODES, fmtTime } from "@/lib/producer-core";
import { change } from "../data/call";
import { isUuid } from "../domain/form";
import type { RunInput, RunSaved } from "../domain/day-run";

const MAX_AT_ONCE = 200;
const MAX_SECONDS = 100000;

/** Saves runs and judge scores from the scorer. Each carries its own id so a resend after a dropped signal is harmless. */
export async function saveRunsAction(eventId: string, runs: RunInput[]): Promise<RunSaved[]> {
  if (!isUuid(eventId) || !Array.isArray(runs)) return [];
  const a = await eventForOffice(eventId);
  if (!a || a === "error" || !a.canRun) return runs.map((r) => ({ clientUuid: r.clientUuid, ok: false, message: "Only this event's office can save runs." }));
  const out: RunSaved[] = [];
  for (const r of runs.slice(0, MAX_AT_ONCE)) {
    const no = (message: string) => out.push({ clientUuid: String(r.clientUuid), ok: false, message });
    if (!isUuid(r.entry) || !isUuid(r.clientUuid)) { no("That run wasn't found."); continue; }
    const score = typeof r.score === "number" && Number.isFinite(r.score) ? r.score : null;
    if (r.judge != null) {
      if (score == null || !Number.isInteger(r.judge)) { no("That isn't a score."); continue; }
      const j = await change("judge_score_save", { p_entry: r.entry, p_judge: r.judge, p_score: score });
      if (j.ok) out.push({ clientUuid: r.clientUuid, ok: true }); else no(j.error);
      continue;
    }
    const code = r.code && NO_TIME_CODES.includes(r.code) ? r.code : null;
    const time = code ? null : typeof r.time === "number" && r.time >= 0 && r.time < MAX_SECONDS ? r.time : null;
    if (time == null && code == null && score == null) { no("Add a time, a score or a no-time code."); continue; }
    const s = await saveRun(r.entry, { time, timeText: code ?? (time != null ? fmtTime(time) : null), code, score, clientUuid: r.clientUuid });
    if (s.ok) out.push({ clientUuid: r.clientUuid, ok: true, resultId: s.data }); else no(s.error);
  }
  revalidatePath(`/producer/events/${eventId}`, "layout");
  return out;
}
