"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { addDays, todayIn, zonedToUtc } from "@/lib/care-dates";
import { CHECKIN_COOKIE, safetyStart } from "../data/safety";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { ID_CHARS, MAX_WATCHERS } from "../config/limits";
import { HOURS_PER_DAY, SEC_PER_HOUR } from "../domain/measures";
import { MS_PER_SECOND } from "@core/config/units";

const HOURS_CHARS = 4;
const CLOCK_CHARS = 5;
const MAX_HOURS_OUT = 48;
const COOKIE_DAYS = 3;

// ---- safety check-in ----------------------------------------------------------------
export async function safetyStartAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const watchers = [...new Set(f.getAll("watcher").map(String).filter((s) => uuidOrNull(s)))];
    if (watchers.length < 1) return { ok: false, message: "Pick at least 1 person to watch over your ride." };
    if (watchers.length > MAX_WATCHERS) return { ok: false, message: `Pick up to ${MAX_WATCHERS} people.` };
    const inH = Number(str(f, "in", HOURS_CHARS));
    let backAt: string;
    const time = str(f, "back", CLOCK_CHARS);
    if (inH > 0 && inH <= MAX_HOURS_OUT) backAt = new Date(Date.now() + inH * SEC_PER_HOUR * MS_PER_SECOND).toISOString();
    else if (/^\d{2}:\d{2}$/.test(time)) {
      backAt = zonedToUtc(today, time, tz);
      if (Date.parse(backAt) <= Date.now()) backAt = zonedToUtc(addDays(today, 1), time, tz);
    } else return { ok: false, message: "Pick when you expect to be back." };
    const horse = await checkHorse(str(f, "horse", ID_CHARS));
    if (!horse.ok) return horse;
    const r = await safetyStart(backAt, watchers, horse.id);
    if (!r.ok) return { ok: false, message: r.error };
    (await cookies()).set(CHECKIN_COOKIE, encodeURIComponent(`${r.id}|${backAt}`), { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: COOKIE_DAYS * HOURS_PER_DAY * SEC_PER_HOUR });
    revalidatePath("/ride/safety");
    revalidatePath("/ride/track");
    return { ok: true, id: r.id, message: `Check-in started. ${watchers.length} ${watchers.length === 1 ? "person is" : "people are"} watching over your ride.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
