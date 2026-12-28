import "server-only";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import type { RunInput, RunSource } from "../data/runs";
import { formatMs, isRunMs, parseSplits, parseTime } from "../domain/runs";
import { LONGEST, idIn, str } from "../domain/form";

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

/** The run a form holds, checked, or the plain words to show. */
export async function readRun(f: FormData, source: RunSource): Promise<RunInput | { ok: false; message: string }> {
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
