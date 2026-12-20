"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { markDone } from "../data/due-data";
import { parseMarkDone } from "../domain/reminder-parse";
import type { Result } from "./dismiss-reminder";

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const refresh = () => { for (const p of ["/reminders", "/today", "/calendar", "/care", "/health/shots"]) revalidatePath(p); };

export async function markDoneAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const parsed = parseMarkDone({
      category: String(f.get("category") ?? ""), event: String(f.get("event") ?? ""), occurs: String(f.get("occurs") ?? ""),
      horse: String(f.get("horse") ?? ""), date: String(f.get("date") ?? ""), days: String(f.get("days") ?? ""),
      title: String(f.get("title") ?? ""), product: String(f.get("product") ?? ""), note: String(f.get("note") ?? ""), today,
    });
    if (!parsed.ok) return parsed;
    const r = await markDone(parsed.value);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: r.id.words };
  } catch { return { ok: false, message: OFFLINE }; }
}
