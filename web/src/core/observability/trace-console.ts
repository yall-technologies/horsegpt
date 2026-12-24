import { currentRequestId } from "./current-request-id";
import { logLine } from "./log-line";

let on = false;

/** Turns every console.error and console.warn on the server into one scrubbed JSON line with the request's number. */
export function traceConsole() {
  if (on) return;
  on = true;
  for (const level of ["error", "warn"] as const) {
    const real = console[level].bind(console);
    console[level] = (...args: unknown[]) => { void currentRequestId().then((id) => real(logLine(level, id, args))); };
  }
}
