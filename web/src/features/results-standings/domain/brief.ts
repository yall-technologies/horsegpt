// W49 (RS-38, R32): the lines a daily brief is written from, numbered so every number the AI writes can point at
// its line ([n]), and the plain list shown when the AI is down. Pure.
import type { TimelineLine } from "./timeline.ts";

export const briefLine = (l: TimelineLine, n: number) =>
  `[${n}] ${[l.horse, l.rider].filter(Boolean).join(" / ") || "Run"} at ${l.event ?? "an event"}${l.className ? `, ${l.className}` : ""}: ` +
  `${l.place != null ? `place ${l.place}` : "no place"}${l.timeText ? `, ${l.timeText}` : ""}${l.moneyCents > 0 ? `, USD ${(l.moneyCents / CENTS).toFixed(2)}` : ""}` +
  `${l.status === "unofficial" ? " (draft)" : ""} on ${l.at.slice(0, DATE_CHARS)}.`;
const CENTS = 100;
const DATE_CHARS = "yyyy-mm-dd".length;

// Lines from the window (newest first), followed only (my own runs are on My Results).
export function briefLines(lines: TimelineLine[], sinceIso: string, max: number): TimelineLine[] {
  return lines.filter((l) => l.why === "following" && l.at.slice(0, DATE_CHARS) >= sinceIso.slice(0, DATE_CHARS)).slice(0, Math.max(0, max));
}

// [n] markers in the AI's text must point at a line that exists; anything else means the text can't be trusted.
export function citesOk(text: string, count: number): boolean {
  const refs = [...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  return refs.length > 0 && refs.every((r) => r >= 1 && r <= count);
}
