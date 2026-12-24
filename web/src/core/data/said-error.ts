import "server-only";
import { NOT_READY, notBuiltYet, SAVE_FAILED } from "./db";
import { isNotBuilt, ownWords, SaidProblem, type DbError } from "./said-words";

const LOAD_FAILED = "It may be a weak signal. Reload the page to try again. Nothing you saved is lost.";

/** Plain words for a failed save. The raw message goes to the server log only. */
export function saidError(e: DbError, fallback = SAVE_FAILED): string {
  const own = ownWords(e);
  if (own) return own;
  console.error("[database]", e?.code ?? "", e?.message ?? e);
  return e && (notBuiltYet(e) || isNotBuilt(e)) ? NOT_READY : fallback;
}

/** For a screen that reads several lists: null when all came back, plain words when any failed. */
export function readProblem(...errors: DbError[]): string | null {
  const first = errors.find(Boolean);
  if (!first) return null;
  console.error("[database read]", first.code ?? "", first.message ?? first);
  return LOAD_FAILED;
}

/** The same for something thrown, such as a lost connection. A SaidProblem already carries words for the person. */
export function saidThrown(e: unknown, fallback = SAVE_FAILED): string {
  if (e instanceof SaidProblem) return e.message;
  return saidError(e instanceof Error ? { code: "code" in e ? String(e.code) : undefined, message: e.message } : null, fallback);
}
