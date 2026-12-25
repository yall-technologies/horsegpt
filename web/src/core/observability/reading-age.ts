// GitHub allows 60 questions an hour without a key and 5,000 with one. One reading asks at most 14, so 42 an hour.
export const KEEP_WITH_KEY_S = 60;
export const KEEP_WITHOUT_KEY_S = 1_200;
const GRACE_S = 300;
const MS_PER_SECOND = 1_000;

/** A reading past its keeping time and a short grace is old news: the screen says "Not known" instead. */
export function tooOld(readAtIso: string, keepS: number, nowMs = Date.now()): boolean {
  const readAt = Date.parse(readAtIso);
  return !Number.isFinite(readAt) || nowMs - readAt > (keepS + GRACE_S) * MS_PER_SECOND;
}
