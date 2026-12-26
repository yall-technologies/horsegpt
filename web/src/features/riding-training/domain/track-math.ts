import { need } from "../../../core/data/need.ts";
import { DEGREES_PER_HALF_TURN, MAX_LATITUDE, MAX_LONGITUDE, MS_PER_SECOND } from "../../../core/config/units.ts";

const COORD_PARTS = 1e6;
const POINT_PARTS = 3;
const LINK_DECIMALS = 6;

// GPS points, distance, gaits and route clean-up. Used by the tracker (browser), the server and unit tests.

/** One GPS point: [longitude, latitude, time in ms since 1970]. GeoJSON order (lng first). */
export type Pt = [number, number, number];
export type Route = { type: "LineString"; coordinates: Pt[] };
export type Gaits = { walk_s: number; trot_s: number; canter_s: number; gallop_s: number; stand_s?: number };

// ---- distance and speed -----------------------------------------------------

const R = 6_371_008.8; // mean Earth radius in metres (IUGG)
const rad = (d: number) => (d * Math.PI) / DEGREES_PER_HALF_TURN;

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
    const v = d / (dt / MS_PER_SECOND);
    if (v > GLITCH_MPS) continue;
    distanceM += d;
    const gait = gaitFor(v);
    g[gait] += dt;
    if (gait !== "stand") movingMs += dt;
    if (v > maxMps) maxMps = v;
  }
  const s = (ms: number) => Math.round(ms / MS_PER_SECOND);
  return {
    distanceM, movingMs, maxMps,
    avgMps: movingMs > 0 ? distanceM / (movingMs / MS_PER_SECOND) : 0,
    gaits: { walk_s: s(g.walk), trot_s: s(g.trot), canter_s: s(g.canter), gallop_s: s(g.gallop), stand_s: s(g.stand) },
  };
}

/** Rounds to 6 decimals (about 11 cm) and keeps every nth point so the saved route stays small. */
export function thinRoute(pts: Pt[], maxPoints = 6000): Pt[] {
  const round = (p: Pt): Pt => [Math.round(p[0] * COORD_PARTS) / COORD_PARTS, Math.round(p[1] * COORD_PARTS) / COORD_PARTS, Math.round(p[2])];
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
    if (!Array.isArray(p) || p.length < POINT_PARTS) continue;
    const [lng = 0, lat = 0, t = 0] = p.map(Number);
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(t)) continue;
    if (lng < -MAX_LONGITUDE || lng > MAX_LONGITUDE || lat < -MAX_LATITUDE || lat > MAX_LATITUDE || t < 0) continue;
    if (pts.length && t < need(pts[pts.length - 1], "pts[pts.length - 1]")[2]) continue;
    pts.push([lng, lat, t]);
  }
  if (pts.length === 0) return null;
  return { type: "LineString", coordinates: thinRoute(pts, maxPoints) };
}

/** A plain link that opens the place in the phone's map app (no map tiles, no key). */
export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(LINK_DECIMALS)},${lng.toFixed(LINK_DECIMALS)}`;
