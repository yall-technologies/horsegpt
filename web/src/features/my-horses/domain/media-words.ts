// "1:05" style video lengths for the Photos and video tab. No imports (unit tested).
const SECS = 60;
const PAD = 2;
export function lengthWords(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / (SECS * SECS));
  const m = Math.floor((s % (SECS * SECS)) / SECS);
  const r = String(s % SECS).padStart(PAD, "0");
  return h > 0 ? `${h}:${String(m).padStart(PAD, "0")}:${r}` : `${m}:${r}`;
}
