import { need } from "../src/core/data/need.ts";
// Riding and training: pure helpers shared by the GPS tracker (browser), the server and unit tests.
// No imports, so node --test can load this file directly.

/** One GPS point: [longitude, latitude, time in ms since 1970]. GeoJSON order (lng first). */
export type Pt = [number, number, number];
export type Route = { type: "LineString"; coordinates: Pt[] };
export type Gaits = { walk_s: number; trot_s: number; canter_s: number; gallop_s: number; stand_s?: number };
export type Units = "us" | "metric";

export const LOG_KINDS = [
  ["ride", "Ride"], ["workout", "Workout"], ["lesson", "Lesson"], ["trail", "Trail ride"],
  ["pattern", "Pattern work"], ["rest", "Rest day"], ["fitness", "Rider fitness"],
] as const;
export type LogKind = (typeof LOG_KINDS)[number][0] | "run";
export const KIND_LABEL: Record<string, string> = { ...Object.fromEntries(LOG_KINDS), run: "Timed run" };
export const isLogKind = (k: string): k is LogKind => k in KIND_LABEL;

export const HOW_LABEL: Record<number, string> = { 1: "Rough", 2: "Not great", 3: "OK", 4: "Good", 5: "Great" };

// ---- distance and speed -----------------------------------------------------

const R = 6_371_008.8; // mean Earth radius in metres (IUGG)
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres between two [lng, lat] points (haversine formula). */
export function haversine(a: [number, number] | Pt, b: [number, number] | Pt): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Faster than any horse (a racing Thoroughbred tops out near 20 m/s): a jump this fast is a GPS glitch. */
export const GLITCH_MPS = 25;
/** Gaps longer than this (lost signal, pause) don't count toward speed or gaits. */
export const GAP_MS = 30_000;

// Gait from GPS speed. Standard approximations for an average riding horse (they overlap between horses):
//   standing < 0.4 m/s, walk < 2.2 m/s (about 5 mph), trot < 4.5 m/s (about 10 mph),
//   canter < 7 m/s (about 15.7 mph), gallop at 7 m/s and above.
export const GAIT_BANDS = { stand: 0.4, walk: 2.2, trot: 4.5, canter: 7 } as const;
export type Gait = "stand" | "walk" | "trot" | "canter" | "gallop";
export function gaitFor(mps: number): Gait {
  if (mps < GAIT_BANDS.stand) return "stand";
  if (mps < GAIT_BANDS.walk) return "walk";
  if (mps < GAIT_BANDS.trot) return "trot";
  if (mps < GAIT_BANDS.canter) return "canter";
  return "gallop";
}

export type RideStats = { distanceM: number; movingMs: number; maxMps: number; avgMps: number; gaits: Gaits };

/**
 * Distance, moving time, top speed and time in each gait from the points.
 * breaks: indexes where a new stretch starts (after a pause), so the gap isn't counted.
 */
export function rideStats(pts: Pt[], breaks: number[] = []): RideStats {
  const brk = new Set(breaks);
  let distanceM = 0, movingMs = 0, maxMps = 0;
  const g = { stand: 0, walk: 0, trot: 0, canter: 0, gallop: 0 };
  for (let i = 1; i < pts.length; i++) {
    if (brk.has(i)) continue;
    const dt = need(pts[i], "pts[i]")[2] - need(pts[i - 1], "pts[i - 1]")[2];
    if (dt <= 0 || dt > GAP_MS) continue;
    const d = haversine(need(pts[i - 1], "pts[i - 1]"), need(pts[i], "pts[i]"));
    const v = d / (dt / 1000);
    if (v > GLITCH_MPS) continue;
    distanceM += d;
    const gait = gaitFor(v);
    g[gait] += dt;
    if (gait !== "stand") movingMs += dt;
    if (v > maxMps) maxMps = v;
  }
  const s = (ms: number) => Math.round(ms / 1000);
  return {
    distanceM, movingMs, maxMps,
    avgMps: movingMs > 0 ? distanceM / (movingMs / 1000) : 0,
    gaits: { walk_s: s(g.walk), trot_s: s(g.trot), canter_s: s(g.canter), gallop_s: s(g.gallop), stand_s: s(g.stand) },
  };
}

/** Rounds to 6 decimals (about 11 cm) and keeps every nth point so the saved route stays small. */
export function thinRoute(pts: Pt[], maxPoints = 6000): Pt[] {
  const round = (p: Pt): Pt => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6, Math.round(p[2])];
  if (pts.length <= maxPoints) return pts.map(round);
  const step = pts.length / maxPoints;
  const out: Pt[] = [];
  for (let i = 0; i < maxPoints - 1; i++) out.push(round(need(pts[Math.floor(i * step)], "pts[Math.floor(i * step)]")));
  out.push(round(need(pts[pts.length - 1], "pts[pts.length - 1]")));
  return out;
}

/** Checks a route from the browser: right shape, real coordinates, times in order. Returns null if not usable. */
export function cleanRoute(v: unknown, maxPoints = 6000): Route | null {
  if (!v || typeof v !== "object") return null;
  const c = (v as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(c)) return null;
  const pts: Pt[] = [];
  for (const p of c) {
    if (!Array.isArray(p) || p.length < 3) continue;
    const [lng = 0, lat = 0, t = 0] = p.map(Number);
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(t)) continue;
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90 || t < 0) continue;
    if (pts.length && t < need(pts[pts.length - 1], "pts[pts.length - 1]")[2]) continue;
    pts.push([lng, lat, t]);
  }
  if (pts.length === 0) return null;
  return { type: "LineString", coordinates: thinRoute(pts, maxPoints) };
}

// ---- words and numbers ------------------------------------------------------

export const M_PER_MILE = 1609.344; // exact, international mile
export const MPS_TO_MPH = 3600 / M_PER_MILE;
export const MPS_TO_KMH = 3.6;

export function distWords(m: number | null | undefined, u: Units = "us"): string {
  const v = Number(m ?? 0);
  if (u === "metric") return v < 1000 ? `${Math.round(v)} m` : `${(v / 1000).toFixed(v < 10_000 ? 2 : 1)} km`;
  const mi = v / M_PER_MILE;
  return `${mi.toFixed(mi < 10 ? 2 : 1)} mi`;
}
export function speedWords(mps: number | null | undefined, u: Units = "us"): string {
  const v = Number(mps ?? 0);
  return u === "metric" ? `${(v * MPS_TO_KMH).toFixed(1)} km/h` : `${(v * MPS_TO_MPH).toFixed(1)} mph`;
}
export const distUnit = (u: Units) => (u === "metric" ? "km" : "miles");
/** A distance typed by the member (miles or km) in metres. */
export const toMetres = (n: number, u: Units) => (u === "metric" ? n * 1000 : n * M_PER_MILE);
export const fromMetres = (m: number, u: Units) => (u === "metric" ? m / 1000 : m / M_PER_MILE);

/** 1:05:09 or 5:09 */
export function clock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
export function minutesWords(min: number | null | undefined): string {
  const v = Math.round(Number(min ?? 0));
  if (v < 60) return `${v} min`;
  const h = Math.floor(v / 60), m = v % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
/** Run time like 15.234 s */
export const runWords = (ms: number | null | undefined) => (ms == null ? "" : `${(ms / 1000).toFixed(3)} s`);

// ---- dates (YYYY-MM-DD, no time zone maths) ----------------------------------

const D = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const Y = (d: Date) => d.toISOString().slice(0, 10);
export const ymdAdd = (ymd: string, n: number) => { const d = D(ymd); d.setUTCDate(d.getUTCDate() + n); return Y(d); };
/** Monday of that week (weeks run Monday to Sunday, like Postgres date_trunc('week')). */
export const mondayOf = (ymd: string) => ymdAdd(ymd, -((D(ymd).getUTCDay() + 6) % 7));

// ---- streaks, goals and badges ------------------------------------------------

export type LogLite = { on_date: string; kind: string; minutes: number | null; distance_m: number | null; run_time_ms: number | null; source?: string | null };
const counts = (l: LogLite) => l.kind !== "rest";

/** Days in a row with a session, ending today (or yesterday, so the streak isn't lost before today's ride). */
export function dayStreak(logs: LogLite[], today: string): number {
  const days = new Set(logs.filter(counts).map((l) => l.on_date));
  let d = days.has(today) ? today : ymdAdd(today, -1);
  let n = 0;
  while (days.has(d)) { n++; d = ymdAdd(d, -1); }
  return n;
}
/** Weeks in a row (Monday to Sunday) with at least one session, ending this week or last week. */
export function weekStreak(logs: LogLite[], today: string): number {
  const weeks = new Set(logs.filter(counts).map((l) => mondayOf(l.on_date)));
  let w = mondayOf(today);
  if (!weeks.has(w)) w = ymdAdd(w, -7);
  let n = 0;
  while (weeks.has(w)) { n++; w = ymdAdd(w, -7); }
  return n;
}
/** Longest run of days in a row, ever. */
export function bestDayStreak(logs: LogLite[]): number {
  const days = [...new Set(logs.filter(counts).map((l) => l.on_date))].sort();
  let best = 0, run = 0, prev = "";
  for (const d of days) { run = prev && ymdAdd(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

export const GOAL_KINDS = [
  ["rides_per_week", "Rides a week", "rides"],
  ["minutes_per_week", "Minutes in the saddle a week", "minutes"],
  ["run_time", "Beat a run time", "seconds"],
  ["distance_month", "Distance a month", "distance"],
  ["custom", "Something else", ""],
] as const;
export type GoalKind = (typeof GOAL_KINDS)[number][0];
export const isGoalKind = (k: string): k is GoalKind => GOAL_KINDS.some((g) => g[0] === k);

export type GoalLite = { kind: GoalKind; target: number | null; animal_id: string | null; starts_on: string; done_at: string | null };
export type LogForGoal = LogLite & { animal_id: string | null };
export type Progress = { have: number; target: number; pct: number; met: boolean; words: string };

/**
 * Progress toward a goal. Targets are stored as: rides (count), minutes, run time in seconds,
 * distance in metres. Weekly goals count this week (Monday to Sunday), distance counts this month.
 */
export function goalProgress(g: GoalLite, logs: LogForGoal[], today: string, u: Units = "us"): Progress | null {
  const t = Number(g.target ?? 0);
  if (g.kind === "custom" || !(t > 0)) return null;
  const mine = logs.filter((l) => counts(l) && (!g.animal_id || l.animal_id === g.animal_id) && l.on_date >= g.starts_on && l.on_date <= today);
  const week = mine.filter((l) => l.on_date >= mondayOf(today));
  const pct = (have: number) => Math.max(0, Math.min(100, Math.round((have / t) * 100)));
  if (g.kind === "rides_per_week") {
    const have = week.filter((l) => l.kind !== "fitness").length;
    return { have, target: t, pct: pct(have), met: have >= t, words: `${have} of ${t} this week` };
  }
  if (g.kind === "minutes_per_week") {
    const have = week.reduce((s, l) => s + (l.minutes ?? 0), 0);
    return { have, target: t, pct: pct(have), met: have >= t, words: `${have} of ${t} minutes this week` };
  }
  if (g.kind === "distance_month") {
    const have = mine.filter((l) => l.on_date.slice(0, 7) === today.slice(0, 7)).reduce((s, l) => s + Number(l.distance_m ?? 0), 0);
    return { have, target: t, pct: pct(have), met: have >= t, words: `${distWords(have, u)} of ${distWords(t, u)} this month` };
  }
  // run_time: lower is better. Progress is how close the best run is to the target.
  const runs = mine.map((l) => l.run_time_ms).filter((v): v is number => v != null && v > 0);
  if (!runs.length) return { have: 0, target: t, pct: 0, met: false, words: `No timed runs yet. Target ${t.toFixed(3)} s` };
  const best = Math.min(...runs) / 1000;
  const met = best <= t;
  return { have: best, target: t, pct: met ? 100 : Math.max(0, Math.min(99, Math.round((t / best) * 100))), met, words: `Best ${best.toFixed(3)} s, target ${t.toFixed(3)} s` };
}

export type Badge = { key: string; title: string; how: string; earned: boolean };

/** Badges worked out from the log itself (nothing extra is stored). */
export function badges(logs: LogLite[], goalsDone: number): Badge[] {
  const real = logs.filter(counts);
  const rides = real.filter((l) => l.kind !== "fitness");
  const km = real.reduce((s, l) => s + Number(l.distance_m ?? 0), 0) / 1000;
  const hours = real.reduce((s, l) => s + (l.minutes ?? 0), 0) / 60;
  const streak = bestDayStreak(logs);
  const B = (key: string, title: string, how: string, earned: boolean): Badge => ({ key, title, how, earned });
  return [
    B("first", "First ride", "Log your first ride or session.", rides.length >= 1),
    B("gps", "On the map", "Track a ride with GPS.", real.some((l) => l.source === "gps")),
    B("ten", "10 rides", "Log 10 rides.", rides.length >= 10),
    B("fifty", "50 rides", "Log 50 rides.", rides.length >= 50),
    B("streak3", "3 days in a row", "Ride or train 3 days in a row.", streak >= 3),
    B("streak7", "7-day streak", "Ride or train 7 days in a row.", streak >= 7),
    B("hours10", "10 hours", "Spend 10 hours riding or training.", hours >= 10),
    B("km100", "100 km", "Cover 100 km (62 miles) on tracked rides.", km >= 100),
    B("fit", "Rider fit", "Log a rider fitness session.", real.some((l) => l.kind === "fitness")),
    B("goal", "Goal met", "Mark a goal done.", goalsDone >= 1),
  ];
}

// ---- fall detection ---------------------------------------------------------

// A hard hit (over about 3 g) followed by about 30 seconds of the phone lying still.
// Phones report acceleration including gravity in m/s² (1 g = 9.80665 m/s²).
export const G = 9.80665;
export const FALL_IMPACT = 3 * G;
export const STILL_MS = 30_000;
/** "Still" = within this much of 1 g in every reading. */
export const STILL_TOL = 0.12 * G;

export type FallState = { impactAt: number | null; stillSince: number | null };
export const newFallState = (): FallState => ({ impactAt: null, stillSince: null });

/** Feed one motion reading (magnitude in m/s², time in ms). Returns true when a fall should be asked about. */
export function fallStep(s: FallState, mag: number, t: number): boolean {
  if (mag >= FALL_IMPACT) { s.impactAt = t; s.stillSince = null; return false; }
  if (s.impactAt == null) return false;
  if (Math.abs(mag - G) <= STILL_TOL) {
    if (s.stillSince == null) s.stillSince = t;
    if (t - s.stillSince >= STILL_MS) { s.impactAt = null; s.stillSince = null; return true; }
  } else {
    s.stillSince = null;
    // Still moving 15 s after the hit: the rider is up (or still riding), forget it.
    if (t - s.impactAt > 15_000) s.impactAt = null;
  }
  return false;
}

/** A plain link that opens the place in the phone's map app (no map tiles, no key). */
export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;

/** What one ride earns: a flat rate per ride, or an hourly rate times the minutes. Null when there is no rate. */
export function rideAmountCents(l: { rate_cents: number | null; rate_per: string | null; minutes: number | null }): number | null {
  if (l.rate_cents == null) return null;
  if (l.rate_per === "hour") return l.minutes ? Math.round((l.rate_cents * l.minutes) / 60) : null;
  return l.rate_cents;
}

/** Billable rides added up for each client: { client, rides, minutes, cents, unpriced }. Biggest first. */
export function billableByClient(rows: { riding_for: string | null; billable: boolean; rate_cents: number | null; rate_per: string | null; minutes: number | null }[]) {
  const m = new Map<string, { client: string; rides: number; minutes: number; cents: number; unpriced: number }>();
  for (const r of rows) {
    if (!r.billable) continue;
    const client = r.riding_for?.trim() || "No client named";
    const e = m.get(client) ?? { client, rides: 0, minutes: 0, cents: 0, unpriced: 0 };
    e.rides += 1; e.minutes += r.minutes ?? 0;
    const c = rideAmountCents(r);
    if (c == null) e.unpriced += 1; else e.cents += c;
    m.set(client, e);
  }
  return [...m.values()].sort((a, b) => b.cents - a.cents);
}
