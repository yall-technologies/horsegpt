// W42 (RS-43): split times for one run, typed or pasted from the timer's split line, e.g.
// "1st barrel 4.10, 2nd barrel 8.32, 3rd barrel 12.05, finish 15.21" or one time per line. Times must go up.
import { FIELD, LIST, TIME } from "../config/limits.ts";

export type Split = { label: string; sec: number };

export function parseSplits(text: string): Split[] | null {
  const parts = text.split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean).slice(0, LIST.splitsMax + 1);
  if (!parts.length || parts.length > LIST.splitsMax) return null;
  const out: Split[] = [];
  for (const [i, p] of parts.entries()) {
    const m = /^(.*?)\s*(\d{1,3}(?:\.\d{1,3})?)\s*s?$/i.exec(p);
    if (!m) return null;
    const sec = Number(m[2]);
    if (out.length && sec <= out[out.length - 1]!.sec) return null;
    out.push({ label: (m[1] || `Split ${i + 1}`).replace(/[:=-]\s*$/, "").trim().slice(0, FIELD.division) || `Split ${i + 1}`, sec });
  }
  return out;
}

/** Each split with the time since the one before. */
export const splitGaps = (s: Split[]) => s.map((x, i) => ({ ...x, gap: i ? Math.round((x.sec - s[i - 1]!.sec) * TIME.millis) / TIME.millis : x.sec }));
