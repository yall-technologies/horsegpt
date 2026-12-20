"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { snooze } from "../data/due-data";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { parseSnooze } from "../domain/reminder-parse";
import type { Result } from "./dismiss-reminder";

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const refresh = () => { for (const p of ["/reminders", "/today", "/calendar", "/care", "/health/shots"]) revalidatePath(p); };

export async function snoozeAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const rules = await loadDaysheetRules();
    const parsed = parseSnooze({
      category: String(f.get("category") ?? ""), event: String(f.get("event") ?? ""), horse: String(f.get("horse") ?? ""),
      occurs: String(f.get("occurs") ?? ""), starts: String(f.get("starts") ?? ""), days: String(f.get("days") ?? ""),
      title: String(f.get("title") ?? ""), allDay: f.get("allDay") === "1", today,
    }, rules);
    if (!parsed.ok) return parsed;
    const r = await snooze(parsed.value);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: `Snoozed to ${parsed.value.toYmd}.` };
  } catch { return { ok: false, message: OFFLINE }; }
}
