// Foal watch: from the signs a member logs, how close is she to foaling? Pure helpers (no server imports):
// the watch screen, the save action and the unit tests share them. This is guidance, not a vet's plan, and the
// screen says so. Every number has its source in FOAL_WATCH_SOURCES and is verified against the page named there.
import type { Countdown } from "./dates";

import { need } from "../../src/core/data/need.ts";
export const FOAL_WATCH_SOURCES = [
  { id: "purdue", label: "Purdue Extension: Foaling (VA-26-W)", href: "https://www.extension.purdue.edu/extmedia/VA/VA-26-W.pdf",
    supports: "Milk calcium above 200 ppm, or milk pH 6.4 or lower: foaling likely within 72 hours (97%). Waxing seen 1 to 4 days before foaling. Call your vet if first-stage labor lasts over 2 hours, no progress 15 minutes into second stage (normally 20 to 30 minutes), red bag appears first, or placenta not passed within 3 hours.", checked: "checked 2026-12-16" },
  { id: "ontario", label: "Ontario Ministry of Agriculture: Foaling and predicting foaling time", href: "https://www.ontario.ca/page/foaling-and-predicting-foaling-time",
    supports: "Once milk calcium passes 100 ppm, check twice a day; 200 ppm and up is ready. Some mares sit at 100 to 175 ppm for days. Waxing 2 to 4 days before foaling. Call your vet if the placenta is kept 4 hours.", checked: "checked 2026-12-16" },
  { id: "msu", label: "Michigan State University Extension: Foaling indicators, mammary fluid changes", href: "https://www.canr.msu.edu/news/foaling_indicators_mammary_fluid_changes",
    supports: "Start testing 10 to 14 days before the due date; when the fluid turns milky white and sticky, foaling is usually within 24 to 48 hours. Evening samples are the most useful.", checked: "checked 2026-12-16" },
] as const;

/** Numbers behind the rules (see FOAL_WATCH_SOURCES). */
export const THRESHOLDS = {
  calciumStart: 100,      // ontario: start checking twice a day
  calciumReady: 200,      // purdue + ontario: above this, foaling likely within 72 hours
  phReady: 6.4,           // purdue: 6.4 or lower, foaling likely within 72 hours
} as const;
// UNKNOWN (no source found, so these never raise the readout to "likely" and are not shown as fact):
//   how soon foaling follows milk streaming or dripping, and any pH higher than 6.4 as a "getting close" mark.
// Waxing alone is only a "getting close" sign: it is seen 1 to 4 days before (purdue, ontario), and mares vary.
// (That mares vary is common knowledge, not a figure we show.)

/** Always shown, with its sources. */
export const VET_LINE = "Call your vet if: a red bag (the red velvety sac) shows before the foal's legs; she has pushed for 15 minutes with no progress; she has been in early labor over 2 hours; the placenta hasn't come out within 3 hours of foaling; or she is in pain, or you are worried. If it's an emergency, don't wait for a callback.";

export type Udder = "none" | "filling" | "full" | "tight_shiny";
export type Milk = "none" | "dripping" | "streaming";
export const UDDER_WORDS: Record<Udder, string> = { none: "Not filling", filling: "Filling", full: "Full", tight_shiny: "Tight and shiny" };
export const MILK_WORDS: Record<Milk, string> = { none: "No milk", dripping: "Dripping", streaming: "Streaming" };

export type Signs = {
  udder?: Udder | null; waxed?: boolean; milk?: Milk | null; relaxed?: boolean; restless?: boolean;
  calcium_ppm?: number | null; ph?: number | null; temp_f?: number | null; note?: string | null;
};

const isUdder = (v: unknown): v is Udder => v === "none" || v === "filling" || v === "full" || v === "tight_shiny";
const isMilk = (v: unknown): v is Milk => v === "none" || v === "dripping" || v === "streaming";
const numIn = (v: unknown, min: number, max: number): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** Signs from a stored record's details (or a form), keeping only what makes sense. */
export function cleanSigns(d: Record<string, unknown> | null | undefined): Signs {
  const x = d ?? {};
  return {
    udder: isUdder(x.udder) ? x.udder : null, waxed: x.waxed === true, milk: isMilk(x.milk) ? x.milk : null,
    relaxed: x.relaxed === true, restless: x.restless === true,
    calcium_ppm: numIn(x.calcium_ppm, 0, 2000), ph: numIn(x.ph, 5, 8.5), temp_f: numIn(x.temp_f, 90, 108),
    note: typeof x.note === "string" && x.note.trim() ? x.note.trim().slice(0, 500) : null,
  };
}

/** Numbers typed on the form: null = left blank, NaN = typed but not a believable number. */
export function typedNumber(raw: string, min: number, max: number): number | null {
  const s = raw.replace(/,/g, "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= min && n <= max ? n : Number.NaN;
}

export const hasAnySign = (s: Signs) =>
  Boolean((s.udder && s.udder !== "none") || s.waxed || (s.milk && s.milk !== "none") || s.relaxed || s.restless
    || s.calcium_ppm != null || s.ph != null || s.temp_f != null || s.note);

/** One line for a logged sign: "Udder full, waxed, milk dripping, calcium 300 ppm". */
export function signWords(s: Signs): string {
  const out: string[] = [];
  if (s.udder && s.udder !== "none") out.push(`udder ${UDDER_WORDS[s.udder].toLowerCase()}`);
  if (s.waxed) out.push("teats waxed");
  if (s.milk && s.milk !== "none") out.push(`milk ${MILK_WORDS[s.milk].toLowerCase()}`);
  if (s.relaxed) out.push("tailhead and vulva relaxed");
  if (s.restless) out.push("restless, sweating or pawing");
  if (s.calcium_ppm != null) out.push(`calcium ${s.calcium_ppm} ppm`);
  if (s.ph != null) out.push(`milk pH ${s.ph}`);
  if (s.temp_f != null) out.push(`${s.temp_f} °F`);
  if (!out.length) return s.note ? "Note only" : "Nothing new";
  const t = out.join(", ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export type LoggedSign = { at: string; signs: Signs };
export type Level = "far" | "close" | "likely";
export type Readiness = {
  level: Level; words: string; reasons: string[]; sourceIds: string[]; lastAt: string | null;
};

export const LEVEL_WORDS: Record<Level, string> = {
  far: "Not close yet",
  close: "Getting close: check every few hours",
  likely: "Likely within 24-72 hours: check often, stay close",
};

/** Signs older than this no longer count (a sign from last week says little about tonight). */
export const FRESH_HOURS = 72;

/**
 * Readout from the latest signs. The newest value of each sign within 72 hours counts.
 *  - likely: milk calcium over 200 ppm, or milk pH 6.4 or lower (purdue; ontario for calcium)
 *  - close: calcium over 100 ppm (ontario), waxed teats (purdue, ontario), full or tight udder, milk showing,
 *    tailhead and vulva relaxed, or restless, sweating or pawing (common signs: no number shown)
 *  - otherwise: not close yet
 */
export function readiness(logs: LoggedSign[], now: Date | string): Readiness {
  const t = new Date(now).getTime();
  const fresh = logs.filter((l) => t - new Date(l.at).getTime() <= FRESH_HOURS * 3_600_000 && new Date(l.at).getTime() <= t + 3_600_000)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const lastAt = logs.length ? need([...logs].sort((a, b) => b.at.localeCompare(a.at))[0], "[...logs].sort((a, b) => b.at.localeCompare(a.at))[0]").at : null;
  const latest = <K extends keyof Signs>(k: K) => { for (const l of fresh) { const v = l.signs[k]; if (v !== null && v !== undefined) return v; } return null; };
  const any = (k: "waxed" | "relaxed" | "restless") => fresh.some((l) => l.signs[k] === true);

  const ca = latest("calcium_ppm") as number | null;
  const ph = latest("ph") as number | null;
  const udder = fresh.map((l) => l.signs.udder).find((u) => u && u !== "none") ?? null;
  const milk = fresh.map((l) => l.signs.milk).find((m) => m && m !== "none") ?? null;

  const likely: string[] = [], close: string[] = [], ids = new Set<string>();
  if (ca != null && ca > THRESHOLDS.calciumReady) { likely.push(`Milk calcium ${ca} ppm is over ${THRESHOLDS.calciumReady}`); ids.add("purdue"); ids.add("ontario"); }
  if (ph != null && ph <= THRESHOLDS.phReady) { likely.push(`Milk pH ${ph} is ${THRESHOLDS.phReady} or lower`); ids.add("purdue"); }
  if (ca != null && ca > THRESHOLDS.calciumStart && ca <= THRESHOLDS.calciumReady) { close.push(`Milk calcium ${ca} ppm is past ${THRESHOLDS.calciumStart}`); ids.add("ontario"); }
  if (any("waxed")) { close.push("Teats waxed"); ids.add("purdue"); ids.add("ontario"); }
  if (udder === "full" || udder === "tight_shiny") close.push(`Udder ${UDDER_WORDS[udder].toLowerCase()}`);
  if (milk) close.push(`Milk ${MILK_WORDS[milk].toLowerCase()}`);
  if (any("relaxed")) close.push("Tailhead and vulva relaxed");
  if (any("restless")) close.push("Restless, sweating or pawing");

  if (likely.length) return { level: "likely", words: LEVEL_WORDS.likely, reasons: likely.concat(close), sourceIds: [...ids], lastAt };
  if (close.length) return { level: "close", words: LEVEL_WORDS.close, reasons: close, sourceIds: [...ids], lastAt };
  return { level: "far", words: LEVEL_WORDS.far, reasons: fresh.length ? ["Nothing logged lately points to foaling soon"] : ["No signs logged in the last 3 days"], sourceIds: [], lastAt };
}

export const CHECK_HOURS = [1, 2, 3] as const;
export const isCheckHours = (n: number): n is (typeof CHECK_HOURS)[number] => (CHECK_HOURS as readonly number[]).includes(n);

/** When to look next: the last look plus the interval. Already past means check now. */
export function nextCheckAt(lastAt: string | null, everyHours: number, now: Date | string): { at: Date; now: boolean } {
  const t = new Date(now);
  if (!lastAt) return { at: t, now: true };
  const at = new Date(new Date(lastAt).getTime() + everyHours * 3_600_000);
  return at.getTime() <= t.getTime() ? { at: t, now: true } : { at, now: false };
}

/** Only a web link opens from the camera field. */
export function cleanCameraUrl(raw: string): string | null | undefined {
  const s = raw.trim();
  if (!s) return null;
  try { const u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); return u.protocol === "https:" || u.protocol === "http:" ? u.toString().slice(0, 500) : undefined; }
  catch { return undefined; }
}

export type WatchGroup = "watch" | "soon";
/** On watch: foal watch window, overdue or past the normal range. Coming up: last trimester and due within `days`. */
export function watchGroup(c: Countdown | null, days = 30): WatchGroup | null {
  if (!c) return null;
  if (c.phase === "foal_watch" || c.phase === "overdue" || c.phase === "past_range") return "watch";
  if (c.phase === "late" && c.daysToDue <= days) return "soon";
  return null;
}

type RecordLike = { kind: string; details: Record<string, unknown>; created_at: string };

/**
 * Signs and night-check settings from a breeding's care records. A settings record has details.setup = true
 * (check_every_hours, camera_url); the newest one wins. Everything else of the kind is a logged sign.
 */
export function watchFromRecords(recs: RecordLike[]): { logs: LoggedSign[]; everyHours: number | null; cameraUrl: string | null } {
  const mine = recs.filter((r) => r.kind === "foal_watch_sign").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const logs: LoggedSign[] = mine.filter((r) => r.details.setup !== true).map((r) => ({ at: r.created_at, signs: cleanSigns(r.details) }));
  const set = mine.filter((r) => r.details.setup === true);
  const hrs = set.map((r) => Number(r.details.check_every_hours)).find((n) => isCheckHours(n)) ?? null;
  const cam = set.find((r) => typeof r.details.camera_url === "string");
  const cameraUrl = cam && cleanCameraUrl(String(cam.details.camera_url)) ? String(cam.details.camera_url) : null;
  return { logs, everyHours: hrs, cameraUrl };
}
