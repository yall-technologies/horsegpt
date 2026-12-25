export const NO_WORK = "no-work";
export const KILLED = "killed";
export const TIMEOUT = "timeout";

const EXIT_WORDS: Record<string, string> = { [NO_WORK]: "found nothing to do", [KILLED]: "was switched off", [TIMEOUT]: "ran out of time", worked: "did its work" };

/** What one job last did. With no run on record it never ran, whatever its switch says. */
export function lastRunWords(enabled: boolean, exit: string, ranAt: string | null): string {
  return ranAt ? `Last run ${EXIT_WORDS[exit || singleReadExit(enabled, 0, false)] ?? "ended"}` : "Never run";
}

export function singleReadExit(enabled: boolean, pending: number, timedOut: boolean): string {
  if (!enabled) return KILLED;
  if (timedOut) return TIMEOUT;
  if (pending === 0) return NO_WORK;
  return "worked";
}
