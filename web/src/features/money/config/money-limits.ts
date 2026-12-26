// Fixed sizes the Money screens use. Anything a person might want to change is an Admin setting instead (core/policy/settings.ts, owner "money").
export const CENTS = 100;
export const MAX_AMOUNT_CENTS = 100_000_000_000;
export const WORDS = { name: 120, short: 60, notes: 1000, id: 36, day: 10, amount: 16 } as const;
export const YMD = { year: 4, month: 7 } as const;
export const MONTHS_IN_YEAR = 12;
export const FULL_PCT = 100;
export const EXPORT_ROWS = 1000;
