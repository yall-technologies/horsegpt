export const FIELD = { name: 80, line: 120, note: 400, price: 12, labNumber: 80, staffNote: 1000, reason: 500 } as const;
export const LIST = { rows: 40, papers: 50, orders: 200 } as const;
export const CODE = { group: 4, size: 130 } as const;
export const DOLLAR = 100;
// Used only if the Admin setting can't be read. The line in force is a system_settings row, changed on the admin panel.
export const PAPER_WORDS = "HorseGPT papers are a record the owner keeps on HorseGPT. They are not a breed registration.";
