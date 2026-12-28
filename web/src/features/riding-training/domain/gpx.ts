import { MAX_LATITUDE, MAX_LONGITUDE } from "../../../core/config/units.ts";
import type { Beat } from "./heart.ts";
import type { Pt } from "./track-math.ts";

// GPX in and out, with a small parser of our own. It reads tags only: no document type, no entities of its own, nothing fetched.

export const GPX_MAX_BYTES = 8_000_000;
/** Points sent on to be saved: keeps the upload under the server's size limit. */
export const GPX_MAX_POINTS = 12_000;
export const GPX_MAX_BEATS = 2_000;
/** Silence longer than this starts a new stretch: a pause, not riding. */
export const GPX_PAUSE_MS = 300_000;

export type GpxRide = { points: Pt[]; breaks: number[]; beats: Beat[] };
type Read = { ok: true; ride: GpxRide } | { ok: false; message: string };
const bad = (message: string): Read => ({ ok: false, message });
const NOT_GPX = "That file isn't a GPX ride file we can read.";

/** The end of the tag that starts at i, skipping any ">" inside quotes. -1 when it never ends. */
function tagEnd(s: string, i: number): number {
  let quote = "";
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (quote) { if (c === quote) quote = ""; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return j;
  }
  return -1;
}
const attr = (tag: string, name: string) => Number(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`).exec(tag)?.[1] || NaN);
const localName = (tag: string) => (/^\/?([^\s/>]+)/.exec(tag)?.[1] ?? "").split(":").pop() ?? "";

export function parseGpx(text: string): Read {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) return bad("That file has parts we don't open, for safety. Export it again as a plain GPX file.");
  const points: Pt[] = [], breaks: number[] = [], beats: Beat[] = [];
  let cur: { lat: number; lon: number; ele?: number; time?: number; hr?: number } | null = null;
  let newStretch = false, isGpx = false, untimed = false, i = 0;
  while ((i = text.indexOf("<", i)) >= 0) {
    if (text.startsWith("<!--", i) || text.startsWith("<![CDATA[", i)) {
      const close = text.indexOf(text[i + 2] === "-" ? "-->" : "]]>", i);
      if (close < 0) return bad(NOT_GPX);
      i = close + 1;
      continue;
    }
    const end = tagEnd(text, i);
    if (end < 0) return bad(NOT_GPX);
    const tag = text.slice(i + 1, end), name = localName(tag), closing = tag.startsWith("/");
    i = end + 1;
    if (name === "gpx") isGpx = true;
    else if (name === "trkseg" && !closing) newStretch = true;
    else if (name === "trkpt") {
      if (!closing) cur = { lat: attr(tag, "lat"), lon: attr(tag, "lon") };
      if (cur && (closing || tag.endsWith("/"))) {
        const { lat, lon, ele, time, hr } = cur;
        cur = null;
        if (!(Math.abs(lat) <= MAX_LATITUDE && Math.abs(lon) <= MAX_LONGITUDE)) continue;
        if (time === undefined || !(time > 0)) { untimed = true; continue; }
        const prev = points[points.length - 1];
        if (prev && time < prev[2]) continue;
        if (prev && (newStretch || time - prev[2] > GPX_PAUSE_MS)) breaks.push(points.length);
        newStretch = false;
        points.push(ele !== undefined && Number.isFinite(ele) ? [lon, lat, time, ele] : [lon, lat, time]);
        if (hr !== undefined && hr > 0) beats.push({ t: time, bpm: Math.round(hr) });
      }
    } else if (cur && !closing && (name === "ele" || name === "time" || name === "hr")) {
      const stop = text.indexOf("<", i);
      const v = text.slice(i, stop < 0 ? i : stop).trim();
      if (name === "time") cur.time = Date.parse(v);
      else if (v) cur[name] = Number(v);
    }
  }
  if (!isGpx) return bad(NOT_GPX);
  if (untimed) return bad("Some points in that file have no time, so speed and distance can't be worked out. Export the recorded ride, not a planned route.");
  if (points.length < 2) return bad("That file has no recorded ride in it.");
  return { ok: true, ride: { points, breaks, beats } };
}

/** A GPX 1.1 file of one ride. Heart rate goes on the point nearest in time, when there is one. */
export function buildGpx(name: string, pts: readonly Pt[], beats: readonly Beat[] = []): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const hr = new Map<number, number>();
  let j = 0;
  for (const b of beats) {
    while (j < pts.length - 1 && Math.abs((pts[j + 1]?.[2] ?? 0) - b.t) <= Math.abs((pts[j]?.[2] ?? 0) - b.t)) j++;
    hr.set(j, b.bpm);
  }
  let body = "<trkseg>";
  pts.forEach((p, i) => {
    const prev = pts[i - 1];
    if (prev && p[2] - prev[2] > GPX_PAUSE_MS) body += "</trkseg><trkseg>";
    const bpm = hr.get(i);
    body += `<trkpt lat="${p[1]}" lon="${p[0]}">${p[3] === undefined ? "" : `<ele>${p[3]}</ele>`}<time>${new Date(p[2]).toISOString()}</time>`
      + `${bpm ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${bpm}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : ""}</trkpt>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="HorseGPT" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>${esc(name)}</name>${body}</trkseg></trk></gpx>\n`;
}

const UUID_BYTES = 16;
const VERSION_BYTE = 6;
const VARIANT_BYTE = 8;
const HEX = 16;
/** The top bits of those two bytes say what kind of uuid it is: version 8 (made by us), standard variant. */
const VERSION_SPAN = 0x10;
const VARIANT_SPAN = 0x40;
const TOP_BIT = 0x80;
/** A uuid made from the content, so the same file from the same rider always gets the same one. */
export async function contentUuid(content: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content))).slice(0, UUID_BYTES);
  hash[VERSION_BYTE] = ((hash[VERSION_BYTE] ?? 0) % VERSION_SPAN) + TOP_BIT;
  hash[VARIANT_BYTE] = ((hash[VARIANT_BYTE] ?? 0) % VARIANT_SPAN) + TOP_BIT;
  const h = Array.from(hash, (b) => b.toString(HEX).padStart(2, "0")).join("");
  return h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
