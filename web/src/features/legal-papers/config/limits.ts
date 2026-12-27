// The longest a box can be. The database keeps the same limits; these only stop typing early.
export const BOXES = { line: 200, long: 1000, name: 120, place: 300, care: 2000, body: 8000, sign: 3000, link: 500, reason: 500 } as const;
export const SHOWN = 100;
