// How long a text can be, as the database keeps it. The lists, the notice before a renewal and the state offices are Admin settings.
export const FIELD = { label: 80, reads: 120, word: 60, line: 120, place: 160, note: 1000, state: 2 } as const;
export const WIDE = { head: 100_000 } as const;
/** The box a brand is drawn in, and how much of a drawing is kept. */
export const PAD = { size: 200, strokes: 40, points: 1200, line: 10, step: 3 } as const;
export const PAPER = { most: 4, bytes: 15_000_000, name: 60 } as const;
