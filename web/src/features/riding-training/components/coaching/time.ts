import { MINUTES_PER_HOUR, SEC_PER_HOUR, SEC_PER_MINUTE } from "../../domain/measures";
import { MS_PER_SECOND } from "@core/config/units";
// "1:05" <-> milliseconds, for comments at a time in a ride video.
export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  const h = Math.floor(s / SEC_PER_HOUR);
  const m = Math.floor((s % SEC_PER_HOUR) / SEC_PER_MINUTE);
  const r = String(s % SEC_PER_MINUTE).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
export function parseTime(t: string): number | null {
  const m = /^\s*(?:(\d{1,2}):)?(\d{1,3}):(\d{1,2})\s*$/.exec(t) ?? /^\s*(\d{1,5})\s*$/.exec(t);
  if (!m) return null;
  if (m.length === 2) return Number(m[1]) * MS_PER_SECOND;
  const [h, mm, ss] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (ss >= SEC_PER_MINUTE) return null;
  return ((h * MINUTES_PER_HOUR + mm) * SEC_PER_MINUTE + ss) * MS_PER_SECOND;
}
