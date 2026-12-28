/** The records database answered with a fault of its own (500 and up), not a no. */
export class RecordsFault extends Error {}

/** Asks once more when a lookup met a fault. The first try has warmed the records up, so the second one usually answers. Only for lookups that change nothing. */
export async function askAgain<T>(look: () => Promise<T>): Promise<T> {
  try {
    return await look();
  } catch (e) {
    if (!(e instanceof Error) || !(e.cause instanceof RecordsFault)) throw e;
    return look();
  }
}
