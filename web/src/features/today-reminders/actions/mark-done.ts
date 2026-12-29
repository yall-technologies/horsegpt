"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { markDone } from "../data/due-data";
import { parseMarkDone } from "../domain/reminder-parse";
import { refreshDay } from "../services/refresh-day";
import type { Result } from "./dismiss-reminder";
import { OFFLINE } from "../domain/action-result";
import { OFF_NOTE, todayOn } from "../data/today-on";

export async function markDoneAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    if (!(await todayOn())) return { ok: false, message: OFF_NOTE };
    const tz = await getTz(), today = todayIn(tz);
    const parsed = parseMarkDone({
      category: String(f.get("category") ?? ""), event: String(f.get("event") ?? ""), occurs: String(f.get("occurs") ?? ""),
      horse: String(f.get("horse") ?? ""), date: String(f.get("date") ?? ""), days: String(f.get("days") ?? ""),
      title: String(f.get("title") ?? ""), product: String(f.get("product") ?? ""), note: String(f.get("note") ?? ""), today,
    });
    if (!parsed.ok) return parsed;
    const r = await markDone(parsed.value);
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: r.id.words };
  } catch { return { ok: false, message: OFFLINE }; }
}
