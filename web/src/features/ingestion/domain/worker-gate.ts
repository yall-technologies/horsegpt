export const NO_WORK = "no-work";
export const KILLED = "killed";
export const TIMEOUT = "timeout";

export function singleReadExit(enabled: boolean, pending: number, timedOut: boolean): string {
  if (!enabled) return KILLED;
  if (timedOut) return TIMEOUT;
  if (pending === 0) return NO_WORK;
  return "worked";
}
