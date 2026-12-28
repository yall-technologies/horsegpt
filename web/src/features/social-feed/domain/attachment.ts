import type { SentFile } from "./extras";

const PIECES: [RegExp, SentFile["kind"]][] = [[/^audio\//, "sound"], [/^video\//, "video"]];
export const kindOfFile = (type: string): SentFile["kind"] => PIECES.find(([k]) => k.test(type))?.[1] ?? "document";
export const ATTACH_TYPES = "audio/mpeg,audio/mp4,audio/x-m4a,audio/webm,audio/ogg,audio/wav,video/mp4,video/quicktime,video/webm,application/pdf,.docx,.xlsx,.pptx,text/csv";

/** How long a sound or video is, in whole seconds. Nothing when the phone can't tell. */
export function secondsOf(url: string, kind: SentFile["kind"]): Promise<number | null> {
  if (kind === "document") return Promise.resolve(null);
  return new Promise((done) => {
    const el = document.createElement(kind === "sound" ? "audio" : "video");
    el.preload = "metadata";
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) ? Math.round(el.duration) : null);
    el.onerror = () => done(null);
    el.src = url;
  });
}

const MINUTE = 60, HOUR = 3600, TWO = 2;
/** 75 is "1:15", 3661 is "1:01:01". */
export function clock(total: number): string {
  const s = Math.max(0, Math.round(total)), two = (n: number) => String(n).padStart(TWO, "0");
  return s >= HOUR ? `${Math.floor(s / HOUR)}:${two(Math.floor((s % HOUR) / MINUTE))}:${two(s % MINUTE)}` : `${Math.floor(s / MINUTE)}:${two(s % MINUTE)}`;
}
/** "1:15" or "75" is 75. Anything else is nothing. */
export function fromClock(text: string): number | null {
  const parts = text.trim().split(":").map(Number);
  return text.trim() && parts.length <= TWO + 1 && parts.every((n) => Number.isFinite(n) && n >= 0) ? parts.reduce((sum, n) => sum * MINUTE + n, 0) : null;
}
