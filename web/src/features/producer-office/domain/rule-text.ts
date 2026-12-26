// A payout rule's tables as words an admin can edit, and back again. No imports: tests load this file.
export type PlaceRow = [from: number, to: number | null, pcts: number[]];
export type Splits = Record<string, number[]>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_DIVISIONS = 6;
const WHOLE = 100;
const SLACK = 0.05; // the database allows the same rounding slack
const PLACE_LINE = /^(\d+)\s*(?:-\s*(\d+)|\+)\s*:\s*(.+)$/;
const SPLIT_LINE = /^(\d+)\s*:\s*(.+)$/;

export const placesToText = (rows: readonly PlaceRow[]) =>
  rows.map(([from, to, pcts]) => `${to === null ? `${from}+` : `${from}-${to}`}: ${pcts.join(", ")}`).join("\n");
export const splitsToText = (splits: Splits) =>
  Object.keys(splits).sort().map((k) => `${k}: ${(splits[k] ?? []).join(", ")}`).join("\n");

const bad = (error: string) => ({ ok: false as const, error });
const lines = (text: string) => text.split("\n").map((t, i) => ({ t: t.trim(), n: i + 1 })).filter((l) => l.t);

/** "40, 30, 30" as percents that add up to 100, or what is wrong with them. */
function percents(raw: string, where: string): Parsed<number[]> {
  const values = raw.split(/[,;\s%]+/).filter(Boolean).map(Number);
  if (!values.length || values.some((v) => !Number.isFinite(v) || v <= 0)) return bad(`${where}: type percents above 0, with commas between them.`);
  const sum = values.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - WHOLE) > SLACK) return bad(`${where}: the percents add up to ${Math.round(sum * 100) / 100}. They have to add up to 100.`);
  return { ok: true, value: values };
}

export function textToPlaces(text: string): Parsed<PlaceRow[]> {
  const rows: PlaceRow[] = [];
  let next: number | null = 1;
  for (const { t, n } of lines(text)) {
    const m = PLACE_LINE.exec(t);
    if (!m) return bad(`Line ${n}: write it like 13-20: 60, 40. The last line is like 201+: 60, 40.`);
    const from = Number(m[1]);
    const to = m[2] === undefined ? null : Number(m[2]);
    if (next === null) return bad(`Line ${n}: nothing can come after the line with a plus.`);
    if (from !== next) return bad(`Line ${n}: it has to start at ${next} entries.`);
    if (to !== null && to < from) return bad(`Line ${n}: the second number is smaller than the first.`);
    const pcts = percents(m[3] ?? "", `Line ${n}`);
    if (!pcts.ok) return pcts;
    rows.push([from, to, pcts.value]);
    next = to === null ? null : to + 1;
  }
  if (!rows.length) return bad("Add at least one line of places.");
  if (next !== null) return bad(`Start the last line with a number and a plus, like ${next}+, so big classes get paid.`);
  return { ok: true, value: rows };
}

export function textToSplits(text: string): Parsed<Splits> {
  const out: Splits = {};
  for (const { t, n } of lines(text)) {
    const m = SPLIT_LINE.exec(t);
    const count = Number(m?.[1]);
    if (!m || count < 1 || count > MAX_DIVISIONS) return bad(`Share line ${n}: start with how many divisions, 1 to ${MAX_DIVISIONS}, like 4: 35, 30, 20, 15.`);
    if (out[String(count)]) return bad(`Share line ${n}: ${count} divisions is listed twice.`);
    const pcts = percents(m[2] ?? "", `Share line ${n}`);
    if (!pcts.ok) return pcts;
    if (pcts.value.length !== count) return bad(`Share line ${n}: ${count} divisions needs ${count} percents.`);
    out[String(count)] = pcts.value;
  }
  return { ok: true, value: out };
}
