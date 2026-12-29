// The rule for moving to the next AI. Pure, so it is unit tested. Admin's order is kept; the one change to it: when an
// account says no for reasons of its own (key refused, out of credits, too many at once), its other models go to the
// back of the line, so the next account answers instead of the same refusal being heard again.
export const BACKUP_BADGE = "Answered by backup model";

const NO_KEY = 401, NO_CREDITS = 402, NOT_ALLOWED = 403, TOO_MANY = 429;
const ACCOUNT_SAID_NO: ReadonlySet<unknown> = new Set([NO_KEY, NO_CREDITS, NOT_ALLOWED, TOO_MANY]);

export const accountSaidNo = (e: unknown): boolean => ACCOUNT_SAID_NO.has((e as { statusCode?: unknown } | null)?.statusCode);

/** Takes the next one to try out of the line: the first whose account hasn't said no, else the first of the rest. */
export function takeNext<T extends { readonly seat: string }>(line: T[], saidNo: ReadonlySet<string>): T | undefined {
  const i = line.findIndex((s) => !saidNo.has(s.seat));
  return line.splice(Math.max(0, i), 1)[0];
}
