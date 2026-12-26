import "server-only";
import { db, loaded } from "@core/data/db";
import { runTimes, type SplitRow } from "../domain/splits";
import { readRows } from "./call";

export type Timer = { id: string; class_id: string | null; name: string; arena: string | null; last_seen_at: string | null; last_problem: string | null };
export type TimerReading = { id: string; timer_id: string; kind: string; split_no: number | null; seconds: number | string | null; created_at: string };
const LAST_READS = 8;

/** Paired timers and their latest readings. The database only shows them to the show office. */
export async function eventTimers(eventId: string) {
  const { sb } = await db();
  const [t, r] = await Promise.all([
    sb.from("event_timers").select("id,class_id,name,arena,last_seen_at,last_problem").eq("event_id", eventId).is("stopped_at", null).order("created_at"),
    sb.from("timer_reads").select("id,timer_id,kind,split_no,seconds,created_at").eq("event_id", eventId).order("created_at", { ascending: false }).limit(LAST_READS),
  ]);
  const timers = loaded((t.data ?? []) as Timer[], t.error, "event_timers");
  const reads = loaded((r.data ?? []) as TimerReading[], r.error, "timer_reads");
  return { timers: timers.rows, reads: reads.rows, failed: timers.failed || reads.failed };
}

/** Start and split times of each run in a class, by run order number. */
export async function classRunTimes(classId: string) {
  return runTimes((await readRows<SplitRow>("class_splits", { p_class: classId })).rows);
}
