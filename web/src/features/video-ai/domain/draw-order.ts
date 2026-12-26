// Reads a pasted draw order, one run on each line: draw number, horse, rider, start time (and a finish time when the list has one).
const TIME_PARTS_MOST = 3;
export const DRAW_ROWS_MAX = 2000;
const DRAW_NO_MAX = 10000;
const NAME_MAX = 120;
const TIME_MAX_S = 999_999;
const MINUTE = 60;
const HOUR = 3600;
const FIELDS = 4;
const FIELDS_WITH_FINISH = 5;

export type DrawRow = { draw_no: number; horse: string; rider: string; start_s: number; end_s?: number };
export type DrawError = { line: number; message: string };
export type DrawOrder = { rows: DrawRow[]; errors: DrawError[] };

/** A time in the video as seconds. Takes 75, 75.5, 1:15 or 1:02:15. Null when it is none of those. */
export function parseTime(text: string): number | null {
  const parts = text.trim().split(":");
  if (parts.length > TIME_PARTS_MOST) return null;
  let total = 0;
  for (const [i, part] of parts.entries()) {
    const last = i === parts.length - 1;
    if (!(last ? /^\d+(\.\d{1,3})?$/ : /^\d+$/).test(part)) return null;
    const n = Number(part);
    if (i > 0 && n >= MINUTE) return null;
    total = total * MINUTE + n;
  }
  return total <= TIME_MAX_S ? total : null;
}

/** Seconds as a place in a video, like 1:15 or 1:02:15. */
export function clockTime(seconds: number): string {
  const all = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(all / HOUR), m = Math.floor((all % HOUR) / MINUTE), s = all % MINUTE;
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

function readLine(text: string): DrawRow | string {
  const f = text.split(text.includes("\t") ? "\t" : ",").map((x) => x.trim());
  if (f.length !== FIELDS && f.length !== FIELDS_WITH_FINISH) return "Write the draw number, horse, rider and start time, with a comma between each.";
  const [no = "", horse = "", rider = "", start = "", finish = ""] = f;
  const draw_no = Number(no);
  if (!/^\d+$/.test(no) || draw_no < 1 || draw_no > DRAW_NO_MAX) return `The draw number has to be a whole number from 1 to ${DRAW_NO_MAX}.`;
  if (!horse && !rider) return "Name the horse or the rider.";
  if (horse.length > NAME_MAX || rider.length > NAME_MAX) return `A name can be ${NAME_MAX} letters at most.`;
  const start_s = parseTime(start);
  if (start_s === null) return "Write the start time in seconds, or like 1:15 or 1:02:15.";
  if (!finish) return { draw_no, horse, rider, start_s };
  const end_s = parseTime(finish);
  if (end_s === null || end_s <= start_s) return "The finish time has to be a time after the start.";
  return { draw_no, horse, rider, start_s, end_s };
}

/** Every good row and every bad line, with its line number. A heading line at the top is passed over. */
export function parseDrawOrder(text: string): DrawOrder {
  const out: DrawOrder = { rows: [], errors: [] };
  const seen = new Set<number>();
  let first = true;
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue;
    const heading = first && /^\s*draw\b/i.test(raw);
    first = false;
    if (heading) continue;
    const row = readLine(raw);
    if (typeof row === "string") out.errors.push({ line: i + 1, message: row });
    else if (seen.has(row.draw_no)) out.errors.push({ line: i + 1, message: `Draw number ${row.draw_no} is on the list twice.` });
    else { seen.add(row.draw_no); out.rows.push(row); }
  }
  if (out.rows.length > DRAW_ROWS_MAX) out.errors.push({ line: 0, message: `Cut ${DRAW_ROWS_MAX} runs at most at one time.` });
  return out;
}
