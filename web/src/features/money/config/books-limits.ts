// Fixed sizes for the overview, the list and the forms of the books. Anything a person might want to change is an Admin setting instead.
export const HOME_ROWS = { recent: 5, horses: 6, bills: 5, budgets: 5 } as const;
export const EVERY_DAY = { from: "2000-01-01", to: "2100-01-01" } as const;
export const FILES = { max: 8, maxBytes: 15_000_000, maxImportBytes: 1_000_000 } as const;
export const BUSINESS_PCT = 100;
export const FIND_WORDS = 80;
export const LINKS_TEXT = 6000;
