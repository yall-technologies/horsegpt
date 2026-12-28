// Sizes the database itself checks (text lengths, years), plus screen sizes. Rules an admin changes live in system_settings.
export const TEXT = { name: 120, barnName: 60, breed: 60, color: 40, markings: 300, place: 120, note: 4000, caption: 300, number: 80, registry: 40, title: 120, milestoneNote: 1000, story: 2000, kind: 40, tagNote: 500, finderNote: 1000, reach: 120, seenAt: 160, alert: 1000, markNote: 80, groupName: 60, cardName: 80, cardNote: 500, video: 200, dna: 80, dnaResult: 200, phone: 40, email: 200, search: 80 } as const;
export const NAME_MAX = TEXT.name;
export const YEAR = { oldest: 1950, digits: 4 } as const;
export const PHOTO = { widest: 1600, quality: 0.85, bytes: 5_000_000, pathChars: 200, idChars: 8 } as const;
export const LIST = { history: 200, notes: 100, photos: 200, videos: 200, follows: 500, owned: 500, claims: 50, milestones: 1000, settings: 500, visitorChars: 64, ties: 1000, parentHits: 10 } as const;
// Used only if the Admin settings can't be read. The numbers in force are system_settings rows, changed on the admin panel.
export const STORY = { kinds: "Other", birthdayDays: 0, rows: 60 } as const;
export const TITLES = { kinds: "", shown: 0 } as const;
export const IDENTITY = { markKinds: "Other", marksMax: 30, colors: "Bay", paperSoonDays: 30 } as const;
export const FINDING = { bulkMax: 50 } as const;
export const PEDIGREE = { least: 3, most: 5, first: 4, siblings: 24, compare: 3, stored: 5 } as const;
export const CARD = { daysFirst: 7, daysMax: 365, viewDays: 30, newsDays: 14, newsRows: 100, photoSeconds: 3600 } as const;
export const WEEK = { days: 7 } as const;
export const VIDEO = { first: 12 } as const;
export const DNA = { kinds: "Other", labs: "", least: 60, deadlineDays: 180 } as const;
// How much each thing that agrees adds, in percent. Together they stay under 95, so a record is only ever suggested.
export const MATCH = { name: 60, year: 20, color: 7, sex: 5 } as const;
// Heights a horse can really have, smallest foal to tallest horse, and the middle of a photo in percent.
export const HEIGHT = { least: 16, most: 90, shownDecimals: 1 } as const;
export const MARK = { middle: 50, whole: 100, step: 1 } as const;
// How big the printed codes are on paper, in pixels at 96 to the inch.
export const CODE = { tag: 150, poster: 220 } as const;
