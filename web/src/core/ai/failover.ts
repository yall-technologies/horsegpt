// The rules for moving to the next AI. Pure, so they are unit tested. Admin's order is kept; the one change to it: when an
// account says no for reasons of its own (key refused, not allowed, out of credits), its other models go to the back of
// the line, so the next account answers instead of the same refusal being heard again. "Too many at once" keeps the
// order, because many services count that for each model.
export const BACKUP_BADGE = "Answered by backup model";
/** How an AI says it stopped because of its own safety rules. */
export const SAFETY_STOP = "content-filter";

const NO_KEY = 401, NO_CREDITS = 402, NOT_ALLOWED = 403, NO_SUCH_MODEL = 404, TOOK_TOO_LONG = 408, TOO_MANY = 429, SERVER_ERROR = 500;
const ACCOUNT_SAID_NO: ReadonlySet<unknown> = new Set([NO_KEY, NO_CREDITS, NOT_ALLOWED]);
const NOT_THE_QUESTION: ReadonlySet<number> = new Set([NO_KEY, NO_CREDITS, NOT_ALLOWED, NO_SUCH_MODEL, TOOK_TOO_LONG, TOO_MANY]);

const statusOf = (e: unknown) => (e as { statusCode?: unknown } | null)?.statusCode;
export const accountSaidNo = (e: unknown): boolean => ACCOUNT_SAID_NO.has(statusOf(e));

/** May the next AI be asked? Yes when the account, the model's set-up, the service or the line failed, or it took too long.
 *  No when the service refused what was sent (400, 413, 422 and the like): the next one would be sent the same. */
export function mayMoveOn(e: unknown): boolean {
  const status = statusOf(e);
  return typeof status !== "number" || NOT_THE_QUESTION.has(status) || status >= SERVER_ERROR;
}

/** Takes the next one to try out of the line: the first whose account hasn't said no, else the first of the rest. */
export function takeNext<T extends { readonly seat: string }>(line: T[], saidNo: ReadonlySet<string>): T | undefined {
  const i = line.findIndex((s) => !saidNo.has(s.seat));
  return line.splice(Math.max(0, i), 1)[0];
}
