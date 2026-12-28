// Fixed sizes of this app's forms and lists. Anything the owner may want to change is an Admin setting instead (settings-breeding.ts).
export const TEXT = { name: 120, note: 600, about: 3000, address: 400, phone: 40, contract: 20_000, tracking: 120, courier: 60, alarm: 300 } as const;
export const LIST = { seasons: 12, rights: 200, csvLine: 2000 } as const;
export const CENTS = 100;
export const HOUR_MS = 3_600_000;
export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;
export const YEARS_AHEAD = 2;
/** The open screen of a foal watch asks again this often, so everyone sees an alarm without touching it. */
export const WATCH_REFRESH_MS = 15_000;
/** Used only when the Admin setting of the same name can't be read. */
export const DESK_START = { replyHours: 24, lowDoses: 10, importRows: 200 } as const;
export const YEARS = { first: 1950, last: 2100 } as const;
