import { need } from "../src/core/data/need.ts";
// Timing files from electric-eye timers and scoring software, turned into draft results for one class.
// Two shapes are read:
//   1. Delimited text (CSV, tab or semicolon), with or without a header row.
//   2. Fixed-width text (what most timer printers and "export to .txt" buttons write), with a header row.
// Columns we look for: run order, back number, rider, horse, time, penalties (seconds added). Extra columns are kept in
// `raw` and ignored. Pure, so it runs in the browser, on the server and in unit tests (tests/unit/timing-import.test.mjs).
// Live, direct links to a timer need each maker's own API; this reads the file the timer or software exports.

export type TimingField = "order" | "back" | "rider" | "horse" | "time" | "penalties" | "place";
export type TimingFormat = "csv" | "tsv" | "semicolon" | "fixed";
export type NoTimeCode = "NT" | "DQ" | "SCR" | "NS" | "RT" | "OT";

export type TimingRow = {
  line: number;                 // line number in the file (1 = first line)
  order: number | null;
  back: string | null;
  rider: string | null;
  horse: string | null;
  timeText: string | null;      // as written
  timeSeconds: number | null;   // the raw run time in seconds
  penalties: number;            // seconds added
  total: number | null;         // time + penalties, null for a no-time
  code: NoTimeCode | null;      // NT, DQ, SCR ...
  place: number | null;         // worked out by placeRows (or read from the file when it has a place column)
  issues: string[];             // plain words, shown next to the row
  raw: Record<string, string>;
};

export type TimingParse = { format: TimingFormat; headers: string[]; mapping: Partial<Record<TimingField, number>>; rows: TimingRow[]; warnings: string[] };

export const TIMING_MAX_ROWS = 1000;

const WORDS: Record<TimingField, string[]> = {
  order: ["order", "run order", "draw", "draw order", "run", "run #", "run no", "ord", "seq", "pos", "position", "go", "#"],
  back: ["back", "back #", "back no", "back number", "backno", "bib", "bib #", "number", "num", "no", "entry", "entry #", "comp #", "competitor #"],
  rider: ["rider", "rider name", "contestant", "exhibitor", "name", "competitor", "athlete", "jockey"],
  horse: ["horse", "horse name", "mount", "animal"],
  time: ["time", "run time", "raw time", "raw", "elapsed", "secs", "seconds", "result", "final time"],
  penalties: ["pen", "pens", "penalty", "penalties", "penalty secs", "faults", "fault", "pen secs", "add"],
  place: ["place", "plc", "pl", "rank"],
};

const norm = (s: string) => s.toLowerCase().replace(/[._\-:]+/g, " ").replace(/\s+/g, " ").trim();

/** Which field a header names, or null. */
export function fieldFor(header: string): TimingField | null {
  const h = norm(header);
  if (!h) return null;
  for (const f of Object.keys(WORDS) as TimingField[]) if (WORDS[f].includes(h)) return f;
  // looser: "Rider Name (First Last)", "Total Time"
  if (/\bpen|fault/.test(h)) return "penalties";
  if (/\bback\b|\bbib\b/.test(h)) return "back";
  if (/\brider|contestant|exhibitor/.test(h)) return "rider";
  if (/\bhorse\b/.test(h)) return "horse";
  if (/\btime\b/.test(h)) return "time";
  if (/\border\b|\bdraw\b/.test(h)) return "order";
  if (/\bplace\b/.test(h)) return "place";
  return null;
}

// ---------- time values ----------

const CODES: Record<string, NoTimeCode> = {
  NT: "NT", "NO TIME": "NT", NOTIME: "NT", DQ: "DQ", DSQ: "DQ", DISQ: "DQ", SCR: "SCR", SCRATCH: "SCR", SCRATCHED: "SCR",
  NS: "NS", "NO SHOW": "NS", DNS: "NS", RT: "RT", "RE RIDE": "RT", RERIDE: "RT", OT: "OT", "OFF TIME": "OT", "OVER TIME": "OT",
};

/** Reads "15.234", "15,234" (decimal comma), "1:02.345", "0:15.2", or a no-time code. */
export function readTime(v: string): { seconds: number | null; code: NoTimeCode | null; ok: boolean } {
  const s = v.trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return { seconds: null, code: null, ok: false };
  if (CODES[s]) return { seconds: null, code: CODES[s], ok: true };
  const m = /^(?:(\d{1,2}):)?(\d{1,3})(?:[.,](\d{1,4}))?$/.exec(s);
  if (!m) return { seconds: null, code: null, ok: false };
  const secs = (m[1] ? Number(m[1]) * 60 : 0) + Number(`${m[2]}.${m[3] ?? "0"}`);
  if (!Number.isFinite(secs) || secs <= 0 || secs > 3600) return { seconds: null, code: null, ok: false };
  return { seconds: Math.round(secs * 1000) / 1000, code: null, ok: true };
}

function readNumber(v: string): number | null {
  const s = v.trim().replace(",", ".");
  if (!s) return null;
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

// ---------- delimited ----------

function splitDelimited(line: string, d: string): string[] {
  const out: string[] = [];
  let f = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { f += '"'; i++; }
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"' && f.trim() === "") { q = true; f = ""; }
    else if (c === d) { out.push(f.trim()); f = ""; }
    else f += c;
  }
  out.push(f.trim());
  return out;
}

function countOutside(line: string, d: string) {
  let n = 0, q = false;
  for (const c of line) { if (c === '"') q = !q; else if (c === d && !q) n++; }
  return n;
}

// ---------- fixed width ----------

/** Column spans of a fixed-width block: runs of character positions that are not blank on every line. */
function fixedSpans(lines: string[]): [number, number][] {
  const width = Math.max(...lines.map((l) => l.length));
  const used = Array.from({ length: width }, (_, i) => lines.some((l) => (l[i] ?? " ") !== " "));
  const spans: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= width; i++) {
    if (used[i] && start < 0) start = i;
    if (!used[i] && start >= 0) { spans.push([start, i]); start = -1; }
  }
  return spans;
}

/** Header labels with their positions, e.g. "BACK #" at 5..11. Labels are split on 2+ spaces, or 1 space between known words. */
function headerLabels(line: string): { label: string; start: number; end: number }[] {
  const parts: { label: string; start: number; end: number }[] = [];
  const re = /\S+(?: \S+)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    // "RIDER NAME" stays one label; "ORD BACK RIDER" (single spaces) splits into known words
    const words = m[0].split(" ");
    if (words.length > 1 && fieldFor(m[0]) == null && words.every((w) => fieldFor(w) != null || w === "#")) {
      let at = m.index;
      for (const w of words) {
        if (w === "#" && parts.length) { need(parts[parts.length - 1], "parts[parts.length - 1]").label += " #"; need(parts[parts.length - 1], "parts[parts.length - 1]").end = at + 1; at += 2; continue; }
        parts.push({ label: w, start: at, end: at + w.length });
        at += w.length + 1;
      }
    } else parts.push({ label: m[0], start: m.index, end: m.index + m[0].length });
  }
  return parts;
}

function parseFixed(lines: { text: string; no: number }[], headerAt: number): { headers: string[]; cells: { no: number; cells: string[] }[] } {
  const header = need(lines[headerAt], "lines[headerAt]").text;
  const labels = headerLabels(header);
  const body = lines.slice(headerAt + 1).filter((l) => !/^[\s=\-_*+|]+$/.test(l.text));
  const spans = fixedSpans([header.replace(/\S/g, "x"), ...body.map((l) => l.text)]);
  // each span belongs to the label it overlaps, else the nearest label on its left
  const owner = spans.map(([s, e]) => {
    const hit = labels.findIndex((l) => l.start < e && l.end > s);
    if (hit >= 0) return hit;
    let best = 0;
    labels.forEach((l, i) => { if (l.start <= s) best = i; });
    return best;
  });
  const cells = body.map((l) => {
    const row = labels.map(() => "");
    spans.forEach(([s, e], i) => {
      const piece = l.text.slice(s, e).trim();
      if (piece) row[(owner[i] ?? 0)] = row[(owner[i] ?? 0)] ? `${row[(owner[i] ?? 0)]} ${piece}` : piece;
    });
    return { no: l.no, cells: row };
  });
  return { headers: labels.map((l) => l.label), cells };
}

// ---------- main ----------

const DEFAULT_ORDER: TimingField[] = ["order", "back", "rider", "horse", "time", "penalties"];

/** Reads a timing file. Never throws: problems come back as row issues and warnings. */
export function parseTiming(text: string): TimingParse {
  const all = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).map((t, i) => ({ text: t.replace(/\s+$/, ""), no: i + 1 }));
  const lines = all.filter((l) => l.text.trim() !== "");
  const warnings: string[] = [];
  if (!lines.length) return { format: "csv", headers: [], mapping: {}, rows: [], warnings: ["The file is empty."] };

  // Pick the delimiter from the first lines; fixed width when none is steady.
  const sample = lines.slice(0, 8).map((l) => l.text);
  const cands: [TimingFormat, string][] = [["tsv", "\t"], ["semicolon", ";"], ["csv", ","]];
  let format: TimingFormat = "fixed";
  let delim = "";
  for (const [f, d] of cands) {
    const counts = sample.map((l) => countOutside(l, d));
    if ((counts[0] ?? 0) >= 2 && counts.filter((c) => c === counts[0]).length >= Math.ceil(sample.length * 0.6)) { format = f; delim = d; break; }
  }

  let headers: string[] = [];
  let cells: { no: number; cells: string[] }[] = [];
  // Header row: the first line (within the first 6) where at least two cells name a known column and none is a number or time
  // (title lines above are skipped).
  const isHeader = (cs: string[]) => cs.filter((c) => fieldFor(c) != null).length >= 2 && !cs.some((c) => /\d/.test(c) && readTime(c).ok);
  if (format === "fixed") {
    const at = lines.slice(0, 6).findIndex((l) => isHeader(headerLabels(l.text).map((x) => x.label)));
    if (at < 0) {
      // No header: split on runs of 2+ spaces, columns in the usual order.
      cells = lines.map((l) => ({ no: l.no, cells: l.text.trim().split(/\s{2,}/) }));
      headers = DEFAULT_ORDER.map((f) => f);
      warnings.push("No header row, so columns were read in the usual order: run order, back number, rider, horse, time, penalties.");
    } else {
      if (at > 0) warnings.push(`Skipped ${at} title ${at === 1 ? "line" : "lines"} above the header.`);
      ({ headers, cells } = parseFixed(lines, at));
    }
  } else {
    const split = lines.map((l) => ({ no: l.no, cells: splitDelimited(l.text, delim) }));
    const at = split.slice(0, 6).findIndex((r) => isHeader(r.cells));
    if (at < 0) {
      headers = DEFAULT_ORDER.map((f) => f);
      cells = split;
      warnings.push("No header row, so columns were read in the usual order: run order, back number, rider, horse, time, penalties.");
    } else {
      if (at > 0) warnings.push(`Skipped ${at} title ${at === 1 ? "line" : "lines"} above the header.`);
      headers = need(split[at], "split[at]").cells.map((h, i) => h || `Column ${i + 1}`);
      cells = split.slice(at + 1);
    }
  }

  const mapping: Partial<Record<TimingField, number>> = {};
  headers.forEach((h, i) => { const f = fieldFor(h); if (f && mapping[f] === undefined) mapping[f] = i; });
  if (mapping.time === undefined) warnings.push("No time column was found. Pick it by hand or check the file.");

  if (cells.length > TIMING_MAX_ROWS) { warnings.push(`Only the first ${TIMING_MAX_ROWS} rows were read.`); cells = cells.slice(0, TIMING_MAX_ROWS); }
  const decimalComma = format === "semicolon";
  const rows = cells.map(({ no, cells: c }) => toRow(no, c, headers, mapping, decimalComma)).filter((r): r is TimingRow => r != null);
  return { format, headers, mapping, rows: placeRows(rows, mapping.place !== undefined), warnings };
}

function toRow(no: number, c: string[], headers: string[], map: Partial<Record<TimingField, number>>, decimalComma: boolean): TimingRow | null {
  const get = (f: TimingField) => (map[f] === undefined ? "" : (c[map[f]!] ?? "").trim());
  const raw: Record<string, string> = {};
  headers.forEach((h, i) => { if (c[i]) raw[h] = c[i]; });
  // skip footers like "Total entries: 24" or repeated header rows
  if (Object.keys(raw).length === 0) return null;
  if (headers.every((h, i) => !c[i] || norm(c[i]) === norm(h))) return null;
  const issues: string[] = [];
  const orderS = get("order");
  const order = orderS ? Number(orderS.replace(/\D+$/, "")) : null;
  if (orderS && !Number.isInteger(order)) issues.push(`Run order "${orderS}" isn't a number.`);
  const back = get("back") || null;
  const rider = get("rider") || null;
  const horse = get("horse") || null;
  if (!rider && !horse && !back) issues.push("No rider, horse or back number.");
  const timeText = get("time") || null;
  const t = readTime(decimalComma ? (timeText ?? "") : (timeText ?? "").replace(/,(?=\d{3}$)/, "."));
  if (!timeText) issues.push("No time.");
  else if (!t.ok) issues.push(`Time "${timeText}" can't be read.`);
  const penS = get("penalties");
  const pen = penS ? readNumber(penS) : 0;
  if (Number.isNaN(pen) || (pen ?? 0) < 0 || (pen ?? 0) > 600) issues.push(`Penalty "${penS}" can't be read.`);
  const penalties = Number.isNaN(pen) || pen == null || pen < 0 || pen > 600 ? 0 : pen;
  const total = t.seconds == null ? null : Math.round((t.seconds + penalties) * 1000) / 1000;
  const placeS = get("place");
  const place = placeS && /^\d+$/.test(placeS) ? Number(placeS) : null;
  return {
    line: no, order: Number.isInteger(order) ? order : null, back, rider, horse, timeText, timeSeconds: t.seconds, penalties, total,
    code: t.code, place, issues, raw,
  };
}

/** Places by total time, fastest first. Ties share a place; no-times get no place. Keeps places the file already had. */
export function placeRows(rows: TimingRow[], keepFilePlaces = false): TimingRow[] {
  if (keepFilePlaces && rows.some((r) => r.place != null)) return rows;
  const timed = rows.filter((r) => r.total != null && !r.issues.length).sort((a, b) => a.total! - b.total!);
  const place = new Map<TimingRow, number>();
  timed.forEach((r, i) => place.set(r, i > 0 && need(timed[i - 1], "timed[i - 1]").total === r.total ? place.get(need(timed[i - 1], "timed[i - 1]"))! : i + 1));
  return rows.map((r) => ({ ...r, place: place.get(r) ?? null }));
}

// ---------- matching to entries ----------

export type EntryForMatch = { id: string; back: string | null; rider: string | null; horse: string | null; animalId: string | null; riderProfileId: string | null };
export type RowMatch = { entryId: string | null; animalId: string | null; riderProfileId: string | null; how: "back" | "names" | "none"; note: string | null };

export const nameKey = (s: string | null) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

/** Ties a timing row to an entry in the class: back number first, then rider + horse names. */
export function matchRow(row: Pick<TimingRow, "back" | "rider" | "horse">, entries: EntryForMatch[]): RowMatch {
  const none: RowMatch = { entryId: null, animalId: null, riderProfileId: null, how: "none", note: null };
  const pick = (e: EntryForMatch, how: RowMatch["how"], note: string | null = null): RowMatch =>
    ({ entryId: e.id, animalId: e.animalId, riderProfileId: e.riderProfileId, how, note });
  if (row.back) {
    const hits = entries.filter((e) => e.back && e.back.trim().toUpperCase() === row.back!.trim().toUpperCase());
    if (hits.length === 1) {
      const e = need(hits[0], "hits[0]");
      const differs = (row.horse && e.horse && nameKey(row.horse) !== nameKey(e.horse)) || (row.rider && e.rider && nameKey(row.rider) !== nameKey(e.rider));
      return pick(e, "back", differs ? `Back ${row.back} is entered as ${[e.rider, e.horse].filter(Boolean).join(" on ")}.` : null);
    }
    if (hits.length > 1) return { ...none, note: `Back ${row.back} is on ${hits.length} entries.` };
  }
  const r = nameKey(row.rider), h = nameKey(row.horse);
  if (r || h) {
    const hits = entries.filter((e) => (!r || nameKey(e.rider) === r) && (!h || nameKey(e.horse) === h) && (r ? nameKey(e.rider) : true) && (h ? nameKey(e.horse) : true));
    if (hits.length === 1) return pick(need(hits[0], "hits[0]"), "names");
  }
  return none;
}

/** "15.234" for the results path (time_text). */
export const secondsText = (s: number | null) => (s == null ? null : s.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""));
