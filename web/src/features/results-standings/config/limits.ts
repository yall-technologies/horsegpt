// Fixed sizes for the Results and standings app: field lengths, read caps and time math.
// These are format and safety caps, so they stay in code. A business limit a person would want
// to change lives in admin settings (results_* rows in system_settings) instead.

/** Longest text kept for a field, by kind of field. */
export const FIELD = {
  date: 10, division: 20, time: 20, score: 40, board: 60, query: 80, name: 120, place: 160, link: 600, note: 1000,
  placeDigits: 6, moneyDigits: 14, minNote: 5, yearChars: 4,
} as const;

/** How many rows a read takes or a list shows. */
export const LIST = {
  horseNames: 60, foundEvents: 40, riders: 20, myRuns: 1000, myHorses: 300, sharedResults: 1000, upcomingEvents: 300, sportResults: 300,
  standingsPairs: 16, sampleLines: 8, upcomingShown: 3, chartMonths: 24, briefSentences: 6, briefChars: 8000, headerSearchLines: 6, splitsMax: 20, runMedia: 50, myVideos: 20,
} as const;

/** Time math and waits. */
export const TIME = {
  searchWaitMs: 300, secondsPerMinute: 60, videoLinkSeconds: 600, longestRunSeconds: 3600, longestPenaltySeconds: 600, millis: 1000, closesSoonDays: 14,
} as const;

/** Number display and sanity bounds. */
export const NUM = {
  timeDecimals: 3, firstYear: 1900, lastPlace: 9999, centsTolerance: 0.005, delimiterShare: 0.6,
} as const;

/** English ordinal endings: 11th to 13th, else by last digit. */
export const ORDINAL = { base: 10, teenFirst: 11, teenLast: 13, third: 3 } as const;

/** Health card math: read-time bucket edges in ms (above the last is "slower"), one decimal place, percent,
 * and the middle and slow-end shares of reads. */
export const HEALTH = { fastMs: 100, okMs: 300, slowMs: 1000, slowestMs: 3000, tenths: 10, percent: 100, middle: 0.5, slowEnd: 0.95 } as const;
export const READ_MS_BUCKETS = [HEALTH.fastMs, HEALTH.okMs, HEALTH.slowMs, HEALTH.slowestMs] as const;
// The storage bucket that holds members' own uploads (videos included). uploads-documents owns it (its BUCKET); named here so
// reading a run's video doesn't import that app's server door, which imports Results back (an import loop). Join-up: move to core.
export const STORAGE = { memberFiles: "records" } as const;
