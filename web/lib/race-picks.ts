import { need } from "../src/core/data/need.ts";
// Race picks: scoring, leaderboard and race-card CSV import. Pure functions (no database), unit-tested in
// tests/unit/race-picks.test.mjs. HorseGPT doesn't take bets: points are for fun only.

export type Pick = {
  win?: string | null; place?: string | null; show?: string | null;
  exactaFirst?: string | null; exactaSecond?: string | null;
};
/** entry id -> finish position (1 = winner). Entries not in the map did not finish in the money or were scratched. */
export type Finish = Record<string, number>;

/** Our own points. Win pick wins: 5. Place pick 1st or 2nd: 3. Show pick in the top 3: 2. Exacta in exact order: 10. */
export const POINTS = { win: 5, place: 3, show: 2, exacta: 10 } as const;

export type Score = { points: number; hits: { win: boolean; place: boolean; show: boolean; exacta: boolean } };

const posOf = (f: Finish, id?: string | null) => (id && Number.isInteger(f[id]) ? (f[id] ?? null) : null);

export function scorePick(p: Pick, finish: Finish): Score {
  const w = posOf(finish, p.win), pl = posOf(finish, p.place), sh = posOf(finish, p.show);
  const hits = {
    win: w === 1,
    place: pl !== null && pl <= 2,
    show: sh !== null && sh <= 3,
    exacta: Boolean(p.exactaFirst && p.exactaSecond && posOf(finish, p.exactaFirst) === 1 && posOf(finish, p.exactaSecond) === 2),
  };
  const points = (hits.win ? POINTS.win : 0) + (hits.place ? POINTS.place : 0) + (hits.show ? POINTS.show : 0) + (hits.exacta ? POINTS.exacta : 0);
  return { points, hits };
}

export type BoardRow = { userId: string; who: string; isMe: boolean; cardId: string; pick: Pick; finish: Finish };
export type BoardLine = { userId: string; who: string; isMe: boolean; races: number; points: number; winHits: number; exactaHits: number; rank: number };

/** Total points per member, best first. Ties share a rank (1, 2, 2, 4). Then more winners, then fewer races, then name. */
export function leaderboard(rows: BoardRow[]): BoardLine[] {
  const by = new Map<string, BoardLine>();
  for (const r of rows) {
    const s = scorePick(r.pick, r.finish);
    const l = by.get(r.userId) ?? { userId: r.userId, who: r.who, isMe: r.isMe, races: 0, points: 0, winHits: 0, exactaHits: 0, rank: 0 };
    l.races++; l.points += s.points; if (s.hits.win) l.winHits++; if (s.hits.exacta) l.exactaHits++;
    by.set(r.userId, l);
  }
  const out = [...by.values()].sort((a, b) => b.points - a.points || b.winHits - a.winHits || a.races - b.races || a.who.localeCompare(b.who));
  out.forEach((l, i) => { l.rank = i > 0 && need(out[i - 1], "out[i - 1]").points === l.points ? need(out[i - 1], "out[i - 1]").rank : i + 1; });
  return out;
}

/** "5-2" or "5/2" -> 2.5 (to sort the favorite first); "even"/"1-1" -> 1. Null when it isn't odds. */
export function oddsValue(ml: string | null | undefined): number | null {
  if (!ml) return null;
  const s = ml.trim().toLowerCase();
  if (s === "even" || s === "evens") return 1;
  const m = /^(\d{1,3})(?:[-/](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const b = m[2] ? Number(m[2]) : 1;
  return b ? Number(m[1]) / b : null;
}

/** Morning line cleaned for saving ("5/2" -> "5-2", "even" -> "1-1"), or null when it isn't valid odds. */
export function cleanOdds(ml: string | null | undefined): string | null {
  if (!ml || !ml.trim()) return null;
  const s = ml.trim().toLowerCase();
  if (s === "even" || s === "evens") return "1-1";
  const m = /^(\d{1,3})(?:[-/](\d{1,2}))?$/.exec(s);
  return m ? (m[2] ? `${m[1]}-${m[2]}` : (m[1] ?? "")) : null;
}

export type CsvEntry = { programNo: string; horseName: string; jockey: string | null; trainer: string | null; morningLine: string | null };
export type CsvResult = { entries: CsvEntry[]; problems: string[] };

/** One CSV line into cells (quotes and doubled quotes allowed). */
export function csvCells(line: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === "," || ch === "\t" || ch === ";") { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const HEAD: Record<string, keyof CsvEntry> = {
  program: "programNo", "program no": "programNo", "program number": "programNo", pp: "programNo", post: "programNo", "#": "programNo", no: "programNo", number: "programNo",
  horse: "horseName", "horse name": "horseName", name: "horseName",
  jockey: "jockey", rider: "jockey", trainer: "trainer",
  ml: "morningLine", "morning line": "morningLine", odds: "morningLine", "m/l": "morningLine",
};
const ORDER: (keyof CsvEntry)[] = ["programNo", "horseName", "jockey", "trainer", "morningLine"];

/**
 * Race card entries from CSV. Columns: program number, horse, jockey, trainer, morning line. A header row is optional
 * and may be in any order. Up to 30 entries; blank lines skipped; each problem names its line.
 */
export function parseRaceCsv(text: string): CsvResult {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).map((l, i) => ({ l, n: i + 1 })).filter((x) => x.l.trim());
  const problems: string[] = [];
  const entries: CsvEntry[] = [];
  if (!lines.length) return { entries, problems: ["The file is empty."] };
  let cols = ORDER;
  const first = csvCells(need(lines[0], "lines[0]").l).map((c) => c.toLowerCase());
  if (first.some((c) => HEAD[c] === "horseName")) {
    cols = first.map((c) => HEAD[c]).filter(Boolean) as (keyof CsvEntry)[];
    if (first.length !== cols.length) problems.push(`Line 1: column${first.length - cols.length > 1 ? "s" : ""} not used: ${first.filter((c) => !HEAD[c]).join(", ")}.`);
    lines.shift();
    cols = first.map((c) => HEAD[c] ?? ("skip" as keyof CsvEntry));
  }
  const seen = new Set<string>();
  for (const { l, n } of lines) {
    if (entries.length >= 30) { problems.push(`Line ${n} and after: a race has at most 30 horses.`); break; }
    const cells = csvCells(l);
    const get = (k: keyof CsvEntry) => { const i = cols.indexOf(k); return i >= 0 ? (cells[i] ?? "").trim() : ""; };
    const programNo = get("programNo").toUpperCase();
    const horseName = get("horseName").replace(/\s+/g, " ");
    if (!horseName) { problems.push(`Line ${n}: no horse name.`); continue; }
    if (!/^[0-9]{1,2}[A-Z]?$/.test(programNo)) { problems.push(`Line ${n}: "${programNo || "(blank)"}" isn't a program number like 1, 2 or 1A.`); continue; }
    if (seen.has(programNo)) { problems.push(`Line ${n}: program number ${programNo} is already used.`); continue; }
    if (horseName.length > 120) { problems.push(`Line ${n}: horse name is too long.`); continue; }
    const rawMl = get("morningLine");
    const morningLine = cleanOdds(rawMl);
    if (rawMl && !morningLine) problems.push(`Line ${n}: morning line "${rawMl}" isn't odds like 5-2; left empty.`);
    seen.add(programNo);
    entries.push({ programNo, horseName, jockey: get("jockey").slice(0, 80) || null, trainer: get("trainer").slice(0, 80) || null, morningLine });
  }
  return { entries, problems };
}
