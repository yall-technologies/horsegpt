import { scrubLog } from "./scrub-log.ts";

const MAX = 4000;

function words(x: unknown): string {
  if (typeof x === "string") return x;
  if (x instanceof Error) return x.stack ?? `${x.name}: ${x.message}`;
  try { return JSON.stringify(x) ?? String(x); } catch { return String(x); }
}

/** One log line as JSON: when, how bad, which request, what happened. Personal details are taken out here, in one place. */
export function logLine(level: "warn" | "error", requestId: string | null, args: unknown[], now = new Date()): string {
  return JSON.stringify({ at: now.toISOString(), level, request_id: requestId, message: scrubLog(args.map(words).join(" ")).slice(0, MAX) });
}
