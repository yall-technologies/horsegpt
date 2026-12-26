"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, longDate, todayIn } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { addRun, deleteRun, updateRun, type RunInput, type RunSource } from "../data/runs";
import { formatMs, isRunMs, parseSplits, parseTime, patternLabel } from "../domain/runs";
import { LONGEST, OFFLINE, idIn, str, type ToolResult } from "./shared";

const SPLITS_MOST = 40;
/** Typed split times may miss the total by this much before we ask. */
const SPLIT_SLACK_MS = 50;
type Times = { ms: number; splits: number[] | null };
const no = (message: string) => ({ ok: false as const, message });

/** The clock's own times, in milliseconds. */
function clockTimes(f: FormData): Times | { ok: false; message: string } {
  const ms = Number(str(f, "ms", LONGEST.short));
  if (!isRunMs(ms)) return no("Time a run first, then save it.");
  const raw = str(f, "splits", LONGEST.splits);
  if (!raw) return { ms, splits: null };
  const splits = raw.split(",").map(Number);
  if (splits.length > SPLITS_MOST || !splits.every((v) => v === 0 || isRunMs(v))) return no("The split times didn't come through. Time the run again.");
  return { ms, splits };
}
/** Times typed by hand. */
function typedTimes(f: FormData): Times | { ok: false; message: string } {
  const ms = parseTime(str(f, "time", LONGEST.time));
  if (ms === null) return no("Type the time in seconds, for example 15.432 or 1:02.50.");
  const raw = str(f, "splits", LONGEST.splits);
  if (!raw) return { ms, splits: null };
  const splits = parseSplits(raw);
  if (!splits) return no("Split times should look like 3.2, 4.5, 4.6, 3.1 (seconds, with commas).");
  if (splits.length > SPLITS_MOST) return no(`Up to ${SPLITS_MOST} split times.`);
  const sum = splits.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - ms) > SPLIT_SLACK_MS) return no(`The split times add up to ${formatMs(sum)} s, but the run time is ${formatMs(ms)} s. Check them.`);
  return { ms, splits };
}

async function readRun(f: FormData, source: RunSource): Promise<RunInput | { ok: false; message: string }> {
  const today = todayIn(await getTz());
  const date = str(f, "date", LONGEST.short) || today;
  if (!isYmd(date)) return no("Pick the date of the run.");
  if (date > addDays(today, 1)) return no("That date is in the future. Pick the day you ran.");
  const horseId = idIn(f, "horse");
  if (horseId && !(await getHorse(horseId))) return no("That horse isn't on your list.");
  const t = source === "manual" ? typedTimes(f) : clockTimes(f);
  if ("ok" in t) return t;
  return {
    ...t, horseId, date, pattern: str(f, "pattern", LONGEST.name) || null,
    eventName: str(f, "event", LONGEST.event) || null, notes: str(f, "notes", LONGEST.notes) || null,
  };
}

/** Save a run from the timer or its video (times come as milliseconds) or the form (typed times). */
export async function saveRunAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  try {
    const asked = str(f, "source", LONGEST.short);
    const source = asked === "timer" || asked === "video" ? asked : "manual";
    const run = await readRun(f, source);
    if ("ok" in run) return run;
    const r = await addRun({ ...run, source });
    if (!r.ok) return no(r.error);
    revalidatePath("/tools/runs");
    const h = run.horseId ? await getHorse(run.horseId) : null;
    return { ok: true, id: r.id, message: `Saved: ${formatMs(run.ms)} s ${patternLabel(run.pattern).toLowerCase()}${h ? ` on ${h.barnName?.trim() || h.name}` : ""}, ${longDate(run.date)}.` };
  } catch { return no(OFFLINE); }
}

/** Fix a saved run: the same form, with typed times. Where it was timed stays as it was. */
export async function updateRunAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  try {
    const id = idIn(f);
    if (!id) return no("That run isn't on your list.");
    const run = await readRun(f, "manual");
    if ("ok" in run) return run;
    const r = await updateRun(id, run);
    if (!r.ok) return no(r.error);
    revalidatePath("/tools/runs", "layout");
    return { ok: true, id, message: `Changed: ${formatMs(run.ms)} s, ${longDate(run.date)}.` };
  } catch { return no(OFFLINE); }
}

export async function deleteRunAction(f: FormData): Promise<void> {
  const id = idIn(f);
  if (id) await deleteRun(id);
  revalidatePath("/tools/runs");
}
