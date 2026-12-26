"use server";
import { revalidatePath } from "next/cache";
import { addDays, todayIn, zonedToUtc } from "@/lib/care-dates";
import { keepCheckin, safetyStart } from "../data/safety";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";
import { loadRideRules } from "../data/load-rules";
import { MS_PER_MINUTE } from "@core/config/units";
import { MINUTES_PER_HOUR } from "../domain/measures";

const MINUTES_CHARS = 5;
const CLOCK_CHARS = 5;

// ---- safety check-in ----------------------------------------------------------------
export async function safetyStartAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const [tz, rules] = await Promise.all([getTz(), loadRideRules()]);
    const today = todayIn(tz);
    const watchers = [...new Set(f.getAll("watcher").map(String).filter((s) => uuidOrNull(s)))];
    if (watchers.length > rules.checkinMaxPeople) return { ok: false, message: `Pick up to ${rules.checkinMaxPeople} people.` };
    const inMin = Number(str(f, "in", MINUTES_CHARS));
    let backAt: string;
    const time = str(f, "back", CLOCK_CHARS);
    if (inMin > 0 && inMin <= rules.checkinMaxHours * MINUTES_PER_HOUR) backAt = new Date(Date.now() + inMin * MS_PER_MINUTE).toISOString();
    else if (/^\d{2}:\d{2}$/.test(time)) {
      backAt = zonedToUtc(today, time, tz);
      if (Date.parse(backAt) <= Date.now()) backAt = zonedToUtc(addDays(today, 1), time, tz);
    } else return { ok: false, message: "Pick when you expect to be back." };
    const horse = await checkHorse(str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    // Nobody picked is fine for a rider under 18 with a linked parent; the database refuses it for everyone else.
    const r = await safetyStart(backAt, watchers, horse.id);
    if (!r.ok) return { ok: false, message: r.error };
    await keepCheckin(r.id, backAt, rules.checkinMaxHours);
    revalidatePath("/ride/safety");
    revalidatePath("/ride/track");
    return { ok: true, id: r.id, message: watchers.length ? `Check-in started. ${watchers.length} ${watchers.length === 1 ? "person is" : "people are"} watching over your ride.` : "Check-in started. Your linked parent is watching over your ride." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
