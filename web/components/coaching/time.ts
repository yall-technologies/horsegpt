// "1:05" <-> milliseconds, for comments at a time in a ride video.
export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
export function parseTime(t: string): number | null {
  const m = /^\s*(?:(\d{1,2}):)?(\d{1,3}):(\d{1,2})\s*$/.exec(t) ?? /^\s*(\d{1,5})\s*$/.exec(t);
  if (!m) return null;
  if (m.length === 2) return Number(m[1]) * 1000;
  const [h, mm, ss] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (ss > 59) return null;
  return ((h * 60 + mm) * 60 + ss) * 1000;
}
