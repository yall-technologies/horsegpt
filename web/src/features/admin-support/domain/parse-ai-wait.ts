/** Reads how long to wait for one model, in milliseconds. Blank = the usual wait. Same bounds the database checks. */
const WAIT_MS = { min: 500, max: 110_000 } as const;

export function parseAiWait(raw: string): number | null | { error: string } {
  const typed = raw.trim();
  if (!typed) return null;
  const ms = Number(typed);
  if (!Number.isInteger(ms) || ms < WAIT_MS.min || ms > WAIT_MS.max) return { error: "A wait is a whole number of milliseconds from 500 to 110000, or blank." };
  return ms;
}
