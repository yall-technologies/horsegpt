// What to answer Stripe after a payment notice. Any answer other than 2xx makes Stripe send it again for up to 3 days.
const HOUR_SECONDS = 3600;
const MS = 1000;

/** The database applies a notice and says "error: ..." instead of failing, so the reason is kept. */
export const noticeFailed = (result: unknown): boolean => typeof result === "string" && result.startsWith("error:");

/**
 * Should Stripe send it again? A real fault: yes. A customer or checkout we don't know: only while it is fresh, because
 * notices can arrive out of order; after an hour it belongs to something else on the same Stripe account.
 */
export function sendAgain(result: unknown, createdSeconds: number, nowMs = Date.now()): boolean {
  if (!noticeFailed(result)) return false;
  return !String(result).startsWith("error: HG_UNKNOWN_") || nowMs / MS - createdSeconds < HOUR_SECONDS;
}

/** A notice is a repeat only when it was finished. One that was cut off halfway has to run again. */
export const isRepeat = (status: string | undefined): boolean => status === "processed";
