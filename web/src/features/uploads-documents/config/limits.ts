// Fixed sizes for the Uploads and documents app: form field lengths, list sizes and file caps.
// These are format and safety caps, so they stay in code (Kinnon, Dec 19). A business limit a person
// would want to change belongs in admin settings instead.

/** Longest text kept for a field, by kind of field. */
export const FIELD = {
  tiny: 10, short: 20, id: 40, label: 60, name: 80, line: 120, place: 160, link: 300, para: 300, note: 1000, longText: 4000,
} as const;

/** How many rows a list reads or shows. */
export const LIST = {
  appHorses: 5, appPages: 3, barns: 50, exampleShows: 4, extractionsPerPost: 6, feeds: 20, flyerClasses: 60,
  gpxFilesAtOnce: 20, linksPerSave: 40, lookupRows: 300, matchNames: 20, memberPages: 12, myHorses: 1000,
  otherHorses: 4, pickerMatches: 12, previewNames: 3, recentImports: 10, recordFiles: 10, reviewRows: 10,
} as const;

/** Reading a scanned PDF: how much of the page its one picture must cover, and the sizes it is read at. */
export const SCAN = { coversPage: 0.8, jpegQuality: 88, leastSide: 500, limitMs: 20_000, longSide: 2000, maxPages: 4, maxPixels: 36_000_000 } as const;

/** File and read caps. */
export const FILE = {
  csvMaxBytes: 900_000, directUploadMiB: 4, emptyPdfMaxBytes: 25_000, flyerTextMinChars: 80, pdfTextMaxChars: 60_000,
  pdfTextMinChars: 300, plainTextMaxBytes: 200_000, readWorkers: 4, reviewBlockMaxBytes: 16_000, rideFileMaxBytes: 25_000_000,
  routeMaxChars: 480_000, routeMaxPoints: 5000, routeUploadMiB: 25, signedLinkSeconds: 600,
} as const;
