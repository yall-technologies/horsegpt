// GitHub allows 60 questions an hour without a key and 5,000 with one. One reading asks at most 14, so 42 an hour.
export const KEEP_WITH_KEY_S = 60;
export const KEEP_WITHOUT_KEY_S = 1_200;
const MS_PER_SECOND = 1_000;

/** Which stretch of time a moment falls in. A new stretch waits for a new reading, so an old one is never shown. */
export function turnAt(keepS: number, nowMs = Date.now()): number {
  return Math.floor(nowMs / (keepS * MS_PER_SECOND));
}
