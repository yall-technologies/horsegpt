import { GAP_MS, haversine, type Pt } from "./track-math.ts";

// One ride being tracked on this phone. Every change is a pure step from one state to the next, so a reload can't lose it.

export type Status = "tracking" | "paused" | "finished";
/** One stretch on the same horses: the first is ridden, any others came along. Its rides are saved apart. */
export type Leg = { at: number; horses: string[]; activeMs: number };
export type TrackMode = "ride" | "day";
export type Tracked = {
  v: 2; clientRef: string; mode: TrackMode; status: Status; startedAt: number; resumedAt: number | null; legs: Leg[];
  pts: Pt[]; breaks: number[]; accSum: number; accN: number; beats: [number, number][]; routeId: string | null; sessionKey: string | null; quietUntil: number;
};
export type Fix = { lng: number; lat: number; t: number; accuracy: number; alt?: number | null };

const SAME_SPOT_MS = 5000;
const STILL_RADIUS_M = 15;
const SIX_DECIMALS = 1e6;
const round6 = (n: number) => Math.round(n * SIX_DECIMALS) / SIX_DECIMALS;

export const startRide = (o: { clientRef: string; mode: TrackMode; horses: string[]; now: number; routeId?: string | null; sessionKey?: string | null }): Tracked => ({
  v: 2, clientRef: o.clientRef, mode: o.mode, status: "tracking", startedAt: o.now, resumedAt: o.now, legs: [{ at: o.now, horses: o.horses, activeMs: 0 }],
  pts: [], breaks: [], accSum: 0, accN: 0, beats: [], routeId: o.routeId ?? null, sessionKey: o.sessionKey ?? null, quietUntil: 0,
});

/** Closes the running time into the last leg. */
const bank = (r: Tracked, now: number): Leg[] => {
  const ran = r.resumedAt === null ? 0 : Math.max(0, now - r.resumedAt);
  return r.legs.map((l, i) => (i === r.legs.length - 1 ? { ...l, activeMs: l.activeMs + ran } : l));
};
export const elapsedMs = (r: Tracked, now: number) => bank(r, now).reduce((s, l) => s + l.activeMs, 0);

export const pauseRide = (r: Tracked, now: number): Tracked => ({ ...r, legs: bank(r, now), resumedAt: null, status: "paused" });
export const finishRide = (r: Tracked, now: number): Tracked => ({ ...r, legs: bank(r, now), resumedAt: null, status: "finished" });
/** Rides on after a pause (or after Finish was tapped too soon). The gap isn't counted. */
export const resumeRide = (r: Tracked, now: number): Tracked => ({
  ...r, status: "tracking", resumedAt: now, breaks: r.pts.length && !r.breaks.includes(r.pts.length) ? [...r.breaks, r.pts.length] : r.breaks,
});

/** Gets on another horse. The time and line so far stay with the last one. */
export function switchHorses(r: Tracked, horses: string[], now: number): Tracked {
  const running = r.resumedAt !== null;
  return { ...r, legs: [...bank(r, now), { at: now, horses, activeMs: 0 }], resumedAt: running ? now : null };
}

/** Adds a reading. Null: nothing new in it (not tracking, too vague, or the same spot again). */
export function addFix(r: Tracked, f: Fix, ignoreM: number, everyMs = 0): Tracked | null {
  const last = r.pts[r.pts.length - 1];
  if (r.status !== "tracking" || f.accuracy > ignoreM) return null;
  const t = Math.max(f.t, last ? last[2] + 1 : 0);
  const lng = round6(f.lng), lat = round6(f.lat);
  if (last && (t - last[2] < everyMs || (last[0] === lng && last[1] === lat && t - last[2] < SAME_SPOT_MS))) return null;
  const pt: Pt = f.alt == null ? [lng, lat, t] : [lng, lat, t, Math.round(f.alt)];
  return { ...r, pts: [...r.pts, pt], accSum: r.accSum + f.accuracy, accN: r.accN + 1 };
}

/** When the horse stopped moving, or null: still going, or no fresh GPS to say so. */
export function stoppedAt(r: Pick<Tracked, "pts">, now: number): number | null {
  const last = r.pts[r.pts.length - 1];
  if (!last || now - last[2] > GAP_MS) return null;
  let since = last[2];
  for (let i = r.pts.length - 1; i >= 0; i--) {
    const p = r.pts[i]!;
    if (haversine(p, last) > STILL_RADIUS_M) return since;
    since = p[2];
  }
  return since;
}

/** Finishes as of an earlier moment: "I stopped a while ago". */
export function finishAsOf(r: Tracked, at: number, now: number): Tracked {
  const done = finishRide(r, now);
  const legs = done.legs.filter((l, i) => i === 0 || l.at < at);
  const last = legs[legs.length - 1]!;
  const cut = r.resumedAt === null ? 0 : Math.max(0, now - Math.max(at, r.resumedAt));
  const pts = r.pts.filter((p) => p[2] <= at);
  return { ...done, legs: [...legs.slice(0, -1), { ...last, activeMs: Math.max(0, last.activeMs - cut) }], pts, breaks: r.breaks.filter((b) => b < pts.length) };
}

/** Each leg with its own part of the line. */
export function legParts(r: Pick<Tracked, "legs" | "pts" | "breaks" | "beats">) {
  return r.legs.map((l, i) => {
    const end = r.legs[i + 1]?.at ?? Infinity;
    const from = i === 0 ? 0 : r.pts.findIndex((p) => p[2] >= l.at);
    const next = r.pts.findIndex((p) => p[2] >= end);
    const start = from < 0 ? r.pts.length : from, stop = next < 0 ? r.pts.length : next;
    return {
      horses: l.horses, activeMs: l.activeMs, pts: r.pts.slice(start, stop), breaks: r.breaks.filter((b) => b > start && b < stop).map((b) => b - start),
      beats: r.beats.filter(([t]) => (i === 0 || t >= l.at) && t < end),
    };
  });
}

/** A ride the older tracker left on this phone, made readable by this one. */
export function readSaved(v: unknown): Tracked | null {
  const s = v as (Partial<Tracked> & { activeMs?: number; v?: number; status?: string }) | null;
  if (!s || !Array.isArray(s.pts) || !s.clientRef || !s.startedAt || !["tracking", "paused", "finished"].includes(s.status ?? "")) return null;
  if (Array.isArray(s.legs) && s.legs.length) return s as Tracked;
  const base = startRide({ clientRef: s.clientRef, mode: "ride", horses: [], now: s.startedAt });
  return { ...base, status: s.status as Status, resumedAt: s.resumedAt ?? null, pts: s.pts, breaks: s.breaks ?? [], accSum: s.accSum ?? 0, accN: s.accN ?? 0,
    legs: [{ at: s.startedAt, horses: [], activeMs: s.activeMs ?? 0 }] };
}
