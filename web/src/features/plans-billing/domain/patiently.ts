const TRIES = 2;
const PAUSE_MS = 400;

/**
 * When Stripe doesn't answer in time we can't know if it did the work. Asking again is safe only for a question, or for
 * a change that carries the same Idempotency-Key: Stripe then answers with what it already did instead of doing it twice.
 */
export async function patiently(safeToRepeat: boolean, ask: () => Promise<Response>, pauseMs = PAUSE_MS): Promise<Response> {
  for (let tries = 1; ; tries++) {
    try {
      return await ask();
    } catch (e) {
      if (!safeToRepeat || tries >= TRIES) throw e;
      await new Promise((r) => setTimeout(r, pauseMs * tries));
    }
  }
}
