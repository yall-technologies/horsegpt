import { need } from "../../src/core/data/need.ts";
// GPX and CSV reading for imports. Plain text parsing, no DOM and no server imports, so it runs in the
// browser, in a server action and under `node --test`.
// GPX 1.1 format: https://www.topografix.com/GPX/1/1/  (Equilab, Strava, Garmin and most watches export it).

export type TrackPoint = { lat: number; lng: number; t: number | null };
export type ParsedRide = {
  name: string | null;
  date: string | null;          // YYYY-MM-DD of the first timed point (UTC)
  points: number;               // points read
  distanceM: number;            // along the whole track
  minutes: number | null;       // first to last timestamp
  avgSpeedMps: number | null;
  route: { type: "LineString"; coordinates: [number, number, number | null][] };
};

const R = 6371008.8; // mean Earth radius in metres (IUGG)
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const attr = (tag: string, name: string) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`).exec(tag);
  return m ? m[1] : null;
};

/** Reads the points of a GPX file (track points, else route points). Throws a plain-words Error if it can't. */
export function parseGpxPoints(xml: string): { name: string | null; points: TrackPoint[] } {
  if (typeof xml !== "string" || !/<gpx[\s>]/i.test(xml)) throw new Error("That file isn't a GPX file.");
  const nameM = /<(?:trk|rte|metadata)[^>]*>[\s\S]*?<name>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/name>/i.exec(xml);
  const name = nameM ? (nameM[1] ?? "").trim().slice(0, 120) || null : null;
  const points: TrackPoint[] = [];
  for (const tagName of ["trkpt", "rtept"]) {
    const re = new RegExp(`<${tagName}\\b([^>]*?)(\\/>|>([\\s\\S]*?)<\\/${tagName}>)`, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml))) {
      const lat = Number(attr((m[1] ?? ""), "lat"));
      const lng = Number(attr((m[1] ?? ""), "lon"));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      const tm = m[3] ? /<time>\s*([^<]+?)\s*<\/time>/i.exec(m[3]) : null;
      const t = tm ? Date.parse((tm[1] ?? "")) : NaN;
      points.push({ lat, lng, t: Number.isFinite(t) ? t : null });
      if (points.length > 200_000) throw new Error("That track is too long to import (over 200,000 points).");
    }
    if (points.length) break;
  }
  if (points.length < 2) throw new Error("No track points found in that GPX file.");
  return { name, points };
}

/** Keeps at most `max` points, evenly spaced, always the first and last. */
export function thin<T>(pts: T[], max: number): T[] {
  if (pts.length <= max) return pts;
  const out: T[] = [];
  const step = (pts.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(need(pts[Math.round(i * step)], "pts[Math.round(i * step)]"));
  return out;
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

/** Whole ride from a GPX file: distance, time, and a route thinned to stay well under 500 KB. */
export function parseGpx(xml: string, maxPoints = 3000): ParsedRide {
  const { name, points } = parseGpxPoints(xml);
  let distanceM = 0;
  for (let i = 1; i < points.length; i++) {
    const d = haversine(need(points[i - 1], "points[i - 1]"), need(points[i], "points[i]"));
    if (d < 1000) distanceM += d; // skip jumps over 1 km between two points (a GPS glitch or a paused watch)
  }
  const timed = points.filter((p) => p.t !== null) as (TrackPoint & { t: number })[];
  const first = timed.length ? Math.min(...timed.map((p) => p.t)) : null;
  const last = timed.length ? Math.max(...timed.map((p) => p.t)) : null;
  const seconds = first !== null && last !== null ? (last - first) / 1000 : null;
  const minutes = seconds !== null && seconds > 0 ? Math.min(1440, Math.round(seconds / 60)) : null;
  const coordinates = thin(points, maxPoints).map((p) => [round(p.lng, 6), round(p.lat, 6), p.t] as [number, number, number | null]);
  return {
    name,
    date: first !== null ? new Date(first).toISOString().slice(0, 10) : null,
    points: points.length,
    distanceM: Math.round(distanceM),
    minutes,
    avgSpeedMps: seconds && seconds > 0 ? round(distanceM / seconds, 2) : null,
    route: { type: "LineString", coordinates },
  };
}

// ---- CSV ----

/** Reads CSV text into rows of cells. Handles quotes, commas and new lines inside quotes, and CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (h: string) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** CSV rows as objects keyed by normalised header ("Foal year" -> foal_year). */
export function csvObjects(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const all = parseCsv(text);
  if (!all.length) return { headers: [], rows: [] };
  const headers = need(all[0], "all[0]").map(norm);
  const rows = all.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headers, rows };
}

/** A date written as YYYY-MM-DD, M/D/YYYY or MM/DD/YY, as YYYY-MM-DD; null if it isn't a real date. */
export function readDate(s: string): string | null {
  const t = s.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (r) { y = +(r[1] ?? ""); m = +(r[2] ?? ""); d = +(r[3] ?? ""); } else {
    r = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t);
    if (!r) return null;
    m = +(r[1] ?? ""); d = +(r[2] ?? ""); y = (r[3] ?? "").length === 2 ? 2000 + +(r[3] ?? "") : +(r[3] ?? "");
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

export const METERS_PER_MILE = 1609.344; // international mile (exact)
