export const BATCH = 100;
export const STOP_MS = 30_000;

/** Asks for one batch after another until one comes back short, or the time is up. Answers how many were dealt with. */
export async function inBatches(ask: (limit: number) => Promise<number>, clock: () => number = Date.now): Promise<number> {
  const stopAt = clock() + STOP_MS;
  let handled = 0;
  for (;;) {
    const n = await ask(BATCH);
    handled += n;
    if (n < BATCH || clock() > stopAt) return handled;
  }
}
