const DAY_MS = 86_400_000;

/** Whole days since 1970 in UTC, to tell one visit day from the next. */
export const dayNumber = (ms: number): number => Math.floor(ms / DAY_MS);
