"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { addDays, isYmd, longDate, todayIn, ymdIn, zonedToUtc } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import {
  CHECKIN_COOKIE, addGoal, addLog, addPlan, deleteGoal, deleteLog, deletePlan, getPlan, getUnits, myCheckin, planToCalendar,
  safetyAlert, safetyDone, safetyPing, safetyStart, setGoalDone, setPlanActive, updateLog, type PlanItem,
} from "@/lib/data/ride";
import {
  KIND_LABEL, cleanRoute, distWords, isGoalKind, isLogKind, mondayOf, rideStats, toMetres, ymdAdd, type Gaits,
} from "@/lib/ride-core";
import { EXERCISE_BY_KEY, FITNESS_BY_KEY, fitnessWhat } from "@/lib/ride-exercises";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { parseMoney } from "@/lib/csv-results";
import { getTz } from "@core/config/tz";

export type FormResult = { ok: boolean; message: string; id?: string } | null;

const NO_SIGNAL = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuidOrNull = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);

function refresh() {
  for (const p of ["/ride", "/ride/routes", "/ride/progress", "/ride/goals", "/ride/plans", "/ride/fitness"]) revalidatePath(p);
  revalidatePath("/ride/[id]", "page");
  revalidatePath("/ride/plans/[id]", "page");
}

async function checkHorse(raw: string): Promise<{ ok: true; id: string | null; name: string | null } | { ok: false; message: string }> {
  const id = uuidOrNull(raw);
  if (!raw || !id) return { ok: true, id: null, name: null };
  const h = await getHorse(id);
  if (!h) return { ok: false, message: "That horse isn't on your list." };
  return { ok: true, id, name: callName(h) };
}

type Billing = { ridingFor: string | null; rateCents: number | null; ratePer: "ride" | "hour" | null; billable: boolean };
function readBilling(get: (k: string) => string): { ok: true; v: Billing } | { ok: false; message: string } {
  const billable = get("billable") === "on";
  const ridingFor = get("ridingFor").trim().slice(0, 120) || null;
  if (!billable) return { ok: true, v: { ridingFor, rateCents: null, ratePer: null, billable: false } };
  const raw = get("rate").trim();
  let rateCents: number | null = null;
  if (raw) {
    const n = parseMoney(raw);
    if (n == null || Number.isNaN(n) || n < 0 || n > 100000) return { ok: false, message: "Enter your rate as a number, like 45 or 45.50." };
    rateCents = Math.round(n * 100);
  }
  return { ok: true, v: { ridingFor, rateCents, ratePer: get("ratePer") === "hour" ? "hour" : "ride", billable: true } };
}

type LogFields = Billing & { animalId: string | null; horseName: string | null; kind: string; onDate: string; minutes: number | null; what: string | null; howItWent: number | null; notes: string | null };

async function readLogForm(f: FormData): Promise<{ ok: true; v: LogFields } | { ok: false; message: string }> {
  const today = todayIn(await getTz());
  const kind = str(f, "kind", 20);
  const onDate = str(f, "date", 10);
  const minRaw = str(f, "minutes", 5);
  const howRaw = str(f, "how", 1);
  if (!isLogKind(kind)) return { ok: false, message: "Pick what kind of session it was." };
  if (!isYmd(onDate)) return { ok: false, message: "Pick the date." };
  if (onDate > addDays(today, 1)) return { ok: false, message: "That date is in the future. Log a session after it happens." };
  const minutes = minRaw === "" ? null : Number(minRaw);
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) return { ok: false, message: "Minutes should be a whole number from 0 to 1440." };
  if (kind !== "rest" && (minutes === null || minutes === 0)) return { ok: false, message: "Say how many minutes it took." };
  const how = howRaw === "" ? null : Number(howRaw);
  if (how !== null && !(how >= 1 && how <= 5)) return { ok: false, message: "Pick how it went, from 1 to 5." };
  const horse = kind === "fitness" ? { ok: true as const, id: null, name: null } : await checkHorse(str(f, "horse", 40));
  if (!horse.ok) return horse;
  const bill = readBilling((k) => str(f, k, 40));
  if (!bill.ok) return bill;
  return {
    ok: true,
    v: { ...bill.v, animalId: horse.id, horseName: horse.name, kind, onDate, minutes, what: str(f, "what", 500) || null, howItWent: how, notes: str(f, "notes", 4000) || null },
  };
}

/** Log a ride, lesson, workout or rest day by hand. */
export async function logSessionAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const r = await readLogForm(f);
    if (!r.ok) return r;
    const v = r.v;
    const saved = await addLog({ ...v, source: "manual" });
    if (!saved.ok) return { ok: false, message: saved.error };
    const lk = await saveLinks("ride", saved.id, parseLinks(str(f, "links", 6000)));
    if (!lk.ok) { refresh(); return { ok: true, id: saved.id, message: "Session saved, but the extra links didn't attach. Open it and try again." }; }
    refresh();
    return { ok: true, id: saved.id, message: `${KIND_LABEL[v.kind]}${v.horseName ? ` on ${v.horseName}` : ""}, ${longDate(v.onDate)}${v.minutes ? `, ${v.minutes} minutes` : ""}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function updateLogAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const id = uuidOrNull(str(f, "id", 40));
    if (!id) return { ok: false, message: "That session wasn't found." };
    const r = await readLogForm(f);
    if (!r.ok) return r;
    const saved = await updateLog(id, r.v);
    if (!saved.ok) return { ok: false, message: saved.error };
    const lk = await saveLinks("ride", id, parseLinks(str(f, "links", 6000)));
    if (!lk.ok) return { ok: false, message: "Changes saved, but the links didn't change. Try again." };
    refresh();
    return { ok: true, id, message: "Changes saved." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function deleteLogAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deleteLog(id);
  refresh();
  redirect("/ride?deleted=1");
}

// ---- GPS ride -----------------------------------------------------------------
export type TrackedRide = {
  clientRef: string; startedAt: number; endedAt: number; activeMs: number; breaks: number[];
  route: { type: "LineString"; coordinates: [number, number, number][] }; accuracyM: number | null;
  horse: string; kind: string; how: string; notes: string;
  links?: string; ridingFor?: string; billable?: boolean; rate?: string; ratePer?: string;
};

/** Saves a finished GPS ride. Distance, speeds and gaits are worked out again here from the points. */
export async function saveTrackedRideAction(t: TrackedRide): Promise<FormResult> {
  try {
    const tz = await getTz();
    if (!t || typeof t !== "object") return { ok: false, message: "That ride didn't come through. Try again." };
    const clientRef = uuidOrNull(String(t.clientRef ?? ""));
    const kind = t.kind === "trail" ? "trail" : "ride";
    // Stats from every point (breaks = where the rider pressed Resume); the saved route is thinned to stay small.
    const route = cleanRoute(t.route);
    const fullRoute = cleanRoute(t.route, Number.MAX_SAFE_INTEGER);
    const breaks = Array.isArray(t.breaks) ? t.breaks.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    const stats = rideStats(fullRoute?.coordinates ?? [], breaks);
    const activeMs = Math.max(0, Math.min(Number(t.activeMs) || 0, 24 * 3600_000));
    const minutes = Math.max(1, Math.round(activeMs / 60000));
    const how = Number(t.how);
    const horse = await checkHorse(String(t.horse ?? ""));
    if (!horse.ok) return horse;
    const started = Number(t.startedAt);
    const onDate = Number.isFinite(started) && started > 0 && started <= Date.now() + 60_000 ? ymdIn(new Date(started), tz) : todayIn(tz);
    const acc = Number(t.accuracyM);
    const gaits: Gaits = stats.gaits;
    const bill = readBilling((k) => (k === "billable" ? (t.billable ? "on" : "") : k === "ridingFor" ? String(t.ridingFor ?? "") : k === "rate" ? String(t.rate ?? "") : String(t.ratePer ?? "")));
    if (!bill.ok) return bill;
    const saved = await addLog({
      animalId: horse.id, kind, onDate: isYmd(onDate) ? onDate : todayIn(tz), minutes, what: kind === "trail" ? "Trail ride (GPS)" : "Ride (GPS)",
      howItWent: how >= 1 && how <= 5 ? how : null, notes: String(t.notes ?? "").trim().slice(0, 4000) || null, source: "gps",
      distanceM: Math.round(stats.distanceM * 10) / 10, avgMps: Math.round(stats.avgMps * 100) / 100, maxMps: Math.round(stats.maxMps * 100) / 100,
      accuracyM: Number.isFinite(acc) && acc >= 0 ? Math.round(acc * 10) / 10 : null, gaits, route, clientRef, ...bill.v,
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    await saveLinks("ride", saved.id, parseLinks(String(t.links ?? "").slice(0, 6000)));
    refresh();
    const u = await getUnits();
    return { ok: true, id: saved.id, message: `Ride saved: ${distWords(stats.distanceM, u)} in ${minutes} minutes${horse.name ? ` on ${horse.name}` : ""}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

// ---- goals --------------------------------------------------------------------
export async function addGoalAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const kind = str(f, "kind", 30);
    if (!isGoalKind(kind)) return { ok: false, message: "Pick what kind of goal." };
    const horse = await checkHorse(str(f, "horse", 40));
    if (!horse.ok) return horse;
    const raw = str(f, "target", 12).replace(",", ".");
    let target: number | null = null;
    if (kind !== "custom") {
      const n = Number(raw);
      if (!raw || !Number.isFinite(n) || n <= 0) return { ok: false, message: kind === "run_time" ? "Type the run time to beat, in seconds, for example 16.5." : "Type a number for your target." };
      if (kind === "rides_per_week" && (n > 21 || !Number.isInteger(n))) return { ok: false, message: "Rides a week should be a whole number up to 21." };
      if (kind === "minutes_per_week" && n > 5000) return { ok: false, message: "That's more minutes than a week has for riding. Try a smaller number." };
      if (kind === "run_time" && n > 3600) return { ok: false, message: "Type the run time in seconds, for example 16.5." };
      target = kind === "distance_month" ? Math.round(toMetres(n, await getUnits())) : n;
    }
    const auto = kind === "rides_per_week" ? `Ride ${target} times a week` : kind === "minutes_per_week" ? `${target} minutes a week in the saddle`
      : kind === "run_time" ? `Run under ${target} seconds` : kind === "distance_month" ? `${raw} ${(await getUnits()) === "metric" ? "km" : "miles"} a month` : "";
    const title = str(f, "title", 120) || auto;
    if (!title) return { ok: false, message: "Say what the goal is." };
    const ends = str(f, "ends", 10);
    if (ends && (!isYmd(ends) || ends < today)) return { ok: false, message: "The end date should be today or later." };
    const saved = await addGoal({ animalId: horse.id, kind, title, target, startsOn: today, endsOn: ends || null });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Goal set: ${title}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
export async function goalDoneAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await setGoalDone(id, str(f, "done", 1) !== "0");
  refresh();
}
export async function deleteGoalAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deleteGoal(id);
  refresh();
}

// ---- plans --------------------------------------------------------------------
export async function addPlanAction(_: FormResult, f: FormData): Promise<FormResult> {
  let id = "";
  try {
    const today = todayIn(await getTz());
    const title = str(f, "title", 120);
    if (!title) return { ok: false, message: "Give the plan a name, for example 'Spring tune-up'." };
    const horse = await checkHorse(str(f, "horse", 40));
    if (!horse.ok) return horse;
    const weeks = Number(str(f, "weeks", 2) || "4");
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) return { ok: false, message: "Pick how many weeks, from 1 to 52." };
    const start = str(f, "start", 10) || today;
    if (!isYmd(start)) return { ok: false, message: "Pick a start date." };
    let parsed: unknown;
    try { parsed = JSON.parse(str(f, "items", 20000) || "[]"); } catch { parsed = []; }
    const items: PlanItem[] = [];
    // Without JavaScript the form sends one pick per day: day0 .. day6.
    for (let d = 0; d < 7; d++) {
      const k = str(f, `day${d}`, 40);
      if (k && EXERCISE_BY_KEY.has(k)) items.push({ day: d, exercise: k, minutes: EXERCISE_BY_KEY.get(k)!.minutes });
    }
    if (Array.isArray(parsed)) {
      for (const it of parsed as Record<string, unknown>[]) {
        const day = Number(it?.day), ex = String(it?.exercise ?? ""), min = Number(it?.minutes);
        if (!Number.isInteger(day) || day < 0 || day > 6 || !EXERCISE_BY_KEY.has(ex)) continue;
        items.push({ day, exercise: ex, minutes: Number.isFinite(min) && min >= 0 && min <= 300 ? Math.round(min) : EXERCISE_BY_KEY.get(ex)!.minutes });
      }
    }
    if (!items.length) return { ok: false, message: "Add at least one exercise to a day." };
    if (items.length > 60) return { ok: false, message: "That's more than 60 exercises a week. Take a few out." };
    items.sort((a, b) => a.day - b.day);
    const saved = await addPlan({ animalId: horse.id, title, goal: str(f, "goal", 300) || null, startsOn: start, weeks, items });
    if (!saved.ok) return { ok: false, message: saved.error };
    id = saved.id;
    refresh();
  } catch { return { ok: false, message: NO_SIGNAL }; }
  redirect(`/ride/plans/${id}?made=1`);
}

/** Every plan item as a weekly calendar entry, for as many weeks as the plan runs. */
export async function planCalendarAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const tz = await getTz();
    const plan = await getPlan(str(f, "id", 40));
    if (!plan) return { ok: false, message: "That plan wasn't found." };
    const hn = plan.animal_id ? await getHorse(plan.animal_id) : null;
    const startMon = mondayOf(plan.starts_on);
    const entries = plan.items.map((it) => {
      let first = ymdAdd(startMon, it.day);
      if (first < plan.starts_on) first = ymdAdd(first, 7);
      const ex = EXERCISE_BY_KEY.get(it.exercise);
      return { title: `${ex?.title ?? "Training"}${hn ? `: ${callName(hn)}` : ""}`, firstDate: first, startsAt: zonedToUtc(first, null, tz) };
    });
    const r = await planToCalendar(plan, entries, tz);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/calendar");
    refresh();
    return { ok: true, message: `Added ${r.id} weekly ${r.id === 1 ? "session" : "sessions"} to your calendar for ${plan.weeks} ${plan.weeks === 1 ? "week" : "weeks"}, starting ${longDate(plan.starts_on)}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

/** Log one plan item as done (today, or the day it was planned). */
export async function logPlanItemAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const plan = await getPlan(str(f, "id", 40));
    if (!plan) return { ok: false, message: "That plan wasn't found." };
    const it = plan.items[Number(str(f, "item", 3))];
    const ex = it ? EXERCISE_BY_KEY.get(it.exercise) : null;
    if (!it || !ex) return { ok: false, message: "That exercise isn't in the plan any more." };
    const date = str(f, "date", 10);
    const onDate = isYmd(date) && date <= today ? date : today;
    const how = Number(str(f, "how", 1));
    const saved = await addLog({
      animalId: plan.animal_id, kind: it.exercise === "rest-turnout" ? "rest" : "workout", onDate, minutes: it.minutes || (it.exercise === "rest-turnout" ? 0 : ex.minutes),
      what: `${ex.title} (${plan.title})`, howItWent: how >= 1 && how <= 5 ? how : null, notes: null, source: "manual",
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Logged: ${ex.title}, ${longDate(onDate)}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function planActiveAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await setPlanActive(id, str(f, "active", 1) === "1");
  refresh();
}
export async function deletePlanAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deletePlan(id);
  refresh();
  redirect("/ride/plans");
}

// ---- rider fitness ----------------------------------------------------------------
export async function logFitnessAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const p = FITNESS_BY_KEY.get(str(f, "program", 20));
    const s = p?.sessions.find((x) => x.day === Number(str(f, "day", 3)));
    if (!p || !s) return { ok: false, message: "Pick a session from the program." };
    const how = Number(str(f, "how", 1));
    const saved = await addLog({
      animalId: null, kind: "fitness", onDate: today, minutes: s.minutes, what: fitnessWhat(p, s), howItWent: how >= 1 && how <= 5 ? how : null, notes: null, source: "manual",
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Logged: ${p.title}, day ${s.day}. Nice work.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

// ---- safety check-in ----------------------------------------------------------------
export async function safetyStartAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const tz = await getTz();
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
