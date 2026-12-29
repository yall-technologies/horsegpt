"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { addDays, safeTz, todayIn, zonedToUtc } from "@/lib/care-dates";
import { CHECKIN_COOKIE, myCheckin, safetyAlert, safetyDone, safetyPing, safetyStart } from "@/lib/data/ride";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, str, uuidOrNull, type FormResult } from "./actions-shared";

// ---- safety check-in ----------------------------------------------------------------
export async function safetyStartAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    // The zone the form was sent from. Only a page still open from before this change leaves it out.
    const sent = str(f, "tz", 64);
    const tz = sent && safeTz(sent) === sent ? sent : await getTz();
    const today = todayIn(tz);
    const watchers = [...new Set(f.getAll("watcher").map(String).filter((s) => uuidOrNull(s)))];
    if (watchers.length < 1) return { ok: false, message: "Pick at least 1 person to watch over your ride." };
    if (watchers.length > 10) return { ok: false, message: "Pick up to 10 people." };
    const inH = Number(str(f, "in", 4));
    let backAt: string;
    const time = str(f, "back", 5);
    if (inH > 0 && inH <= 48) backAt = new Date(Date.now() + inH * 3600_000).toISOString();
    else if (/^\d{2}:\d{2}$/.test(time)) {
      backAt = zonedToUtc(today, time, tz);
      // The night the clocks go back, 1:50 comes twice. If the first has passed, they mean the second, not tomorrow.
      if (Date.parse(backAt) <= Date.now()) backAt = zonedToUtc(today, time, tz, "second");
      if (Date.parse(backAt) <= Date.now()) backAt = zonedToUtc(addDays(today, 1), time, tz);
    } else return { ok: false, message: "Pick when you expect to be back." };
    const horse = await checkHorse(str(f, "horse", 40));
    if (!horse.ok) return horse;
    const r = await safetyStart(backAt, watchers, horse.id);
    if (!r.ok) return { ok: false, message: r.error };
    (await cookies()).set(CHECKIN_COOKIE, encodeURIComponent(`${r.id}|${backAt}`), { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: 3 * 24 * 3600 });
    revalidatePath("/ride/safety");
    revalidatePath("/ride/track");
    return { ok: true, id: r.id, message: `Check-in started. ${watchers.length} ${watchers.length === 1 ? "person is" : "people are"} watching over your ride.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function safetyPingAction(lat: number, lng: number): Promise<{ ok: boolean; message?: string }> {
  try {
    const c = await myCheckin();
    if (!c) return { ok: false, message: "No check-in is running." };
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return { ok: false };
    const r = await safetyPing(c.id, lat, lng);
    if (!r.ok) return { ok: false, message: r.error };
    return { ok: true };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function safetyDoneAction(_: FormResult, _f: FormData): Promise<FormResult> {
  void _f;
  try {
    const c = await myCheckin();
    const jar = await cookies();
    if (!c) { jar.delete(CHECKIN_COOKIE); return { ok: true, message: "No check-in was running." }; }
    const r = await safetyDone(c.id);
    jar.delete(CHECKIN_COOKIE);
    revalidatePath("/ride/safety");
    revalidatePath("/ride/track");
    return r.ok ? { ok: true, message: "Glad you're back safe. Your watchers can no longer see your location." } : { ok: true, message: `${r.error} We've cleared it from this phone.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

/** "I need help" or a fall nobody cancelled: tell the watchers now, with the last known position. */
export async function safetyAlertAction(lat: number | null, lng: number | null): Promise<FormResult> {
  try {
    const c = await myCheckin();
    if (!c) return { ok: false, message: "No check-in is running, so no one could be told. If you're hurt, call 911." };
    const okPos = lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    const r = await safetyAlert(c.id, okPos ? lat : null, okPos ? lng : null);
    if (!r.ok) return { ok: false, message: `${r.error} If you're hurt, call 911.` };
    revalidatePath("/ride/safety");
    return { ok: true, message: `Help alert sent to your watchers${okPos ? " with your location" : ""}. If you're hurt, call 911 too.` };
  } catch { return { ok: false, message: `${NO_SIGNAL} If you're hurt, call 911.` }; }
}
