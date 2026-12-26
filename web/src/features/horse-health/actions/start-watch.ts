"use server";
import { todayIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { send } from "../data/call";
import { healthNumbers } from "../data/numbers";
import type { ActionResult } from "../domain/result";
import { isSlot } from "../domain/stages";
import { showAgain } from "../services/show-again";

const HORSES_MAX = 30, REASON_LETTERS = 200;

/** Watches one or many horses after they may have been near a sick one: temperature checks go on the calendar until the days are up. */
export async function startWatchAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const ids = [...new Set(f.getAll("horse").map(String))].slice(0, HORSES_MAX), tz = await getTz();
  const first = { date: String(f.get("date") ?? "") || todayIn(tz), time: String(f.get("time") ?? "") || "07:00" };
  if (!ids.length) return { ok: false, message: "Pick at least one horse." };
  if (!isSlot(first)) return { ok: false, message: "Pick the day and time of the first check." };
  const sent = await Promise.all(ids.map((id) => send<string>("health_watch_start", {
    p_animal: id, p_first: zonedToUtc(first.date, first.time, tz), p_tz: tz, p_alert: String(f.get("alert") ?? "") || null, p_reason: String(f.get("reason") ?? "").slice(0, REASON_LETTERS) || null,
  })));
  for (const id of ids) await showAgain(id);
  const started = sent.filter((s) => s.ok).length, problem = sent.find((s) => !s.ok);
  if (!started) return { ok: false, message: problem && !problem.ok ? problem.error : "" };
  const n = await healthNumbers();
  return { ok: true, message: `Watching ${started} horse${started === 1 ? "" : "s"} for ${n.health_watch_days} days, ${n.health_watch_checks} temperature checks a day. Each check is on the calendar with a reminder.${problem && !problem.ok ? ` ${ids.length - started} not started: ${problem.error}` : ""}` };
}
