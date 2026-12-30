"use server";
import { longDate, todayIn } from "@/lib/care-dates";
import { LOOK_AT_PAPER, positiveCoggins, savedWarning } from "@/lib/coggins-saved";
import { addCareRecord, callName, listHorses } from "@/lib/data/care";
import { listShotRecords } from "@/lib/data/shots";
import { getTz } from "@core/config/tz";
import { shotRules } from "../data/shot-rules";
import type { ActionResult } from "../domain/result";
import { nextDue, readShot, SHOT_KINDS, shotWords } from "../domain/shot-entry";
import { showAgain } from "../services/show-again";

const HORSES_MAX = 30;

/** Logs a vaccine, deworming, egg count or Coggins for one or many horses, and puts the next one on the calendar. */
export async function logShotAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const [tz, rules, listed, records] = await Promise.all([getTz(), shotRules(), listHorses(), listShotRecords()]);
  const shot = readShot(f, todayIn(tz), rules);
  if (typeof shot === "string") return { ok: false, message: shot };
  const ids = [...new Set(f.getAll("horse").map(String))].slice(0, HORSES_MAX), horses = listed.rows.filter((h) => ids.includes(h.id));
  if (!ids.length) return { ok: false, message: "Pick at least one horse." };
  if (horses.length !== ids.length) return { ok: false, message: "One of those horses isn't on your list." };
  const saved: string[] = [], failed: string[] = [];
  let problem = "";
  for (const h of horses) {
    const before = records.rows.filter((r) => r.horseId === h.id && r.on <= shot.date), next = nextDue(h.id, shot, before, h.foalYear ?? null, rules);
    const r = await addCareRecord({ animalId: h.id, area: shot.kind === "coggins" ? "travel" : "vaccines", kind: shot.kind, title: shot.title, date: shot.date, details: shot.details, nextDueOn: next });
    if (!r.ok) { problem ||= r.error; failed.push(callName(h)); continue; }
    await showAgain(h.id);
    saved.push(`${callName(h)}${next ? `: next due ${longDate(next)}` : ""}.`, shotWords(h.id, shot, before, h.foalYear ?? null, rules));
  }
  if (!saved.length) return { ok: false, message: problem };
  const lines = [`Logged ${SHOT_KINDS[shot.kind].toLowerCase()}.`, ...saved, failed.length ? `Not saved for ${failed.join(", ")}: try those again.` : ""].filter(Boolean);
  if (positiveCoggins(shot.kind, shot.details.result)) return savedWarning(...lines, LOOK_AT_PAPER);
  return { ok: true, message: lines.join(" "), lines };
}
