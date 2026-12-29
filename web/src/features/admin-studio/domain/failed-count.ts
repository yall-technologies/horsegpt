/** Everything the Failed jobs page lists, as one number. Null when any part didn't answer, so a missing part never reads as fewer. */
export const failedCount = (...parts: (number | null)[]): number | null =>
  parts.reduce<number | null>((sum, n) => (sum === null || n === null ? null : sum + n), 0);
