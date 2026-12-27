// Fixed sizes of FarmFund's boxes. They match the database's own checks; anything a person might want to change is an Admin setting instead.
export const BOXES = { name: 120, line: 160, what: 1000, notes: 2000, statement: 6000, reason: 500, summary: 600, words: 300, list: 8000, link: 500, key: 50, paper: 200 } as const;
export const SHOWN = { results: 40, next: 6, payments: 12 } as const;
export const FILE = { max: 8, maxBytes: 15_000_000 } as const;
export const YEAR_MONTHS = 12;
