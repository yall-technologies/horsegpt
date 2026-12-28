// Shapes the database holds this app to: how long a text can be and the widest numbers it takes. What members may do per day,
// the lists they pick from and the warning lines are Admin settings, read in data/rules.ts.
export const TEXT = { tag: 30, word: 60, name: 80, line: 120, place: 120, title: 160, contact: 200, note: 300, body: 1000, notes: 2000 } as const;
export const WIDE = { weight: 4000, runs: 200, runsADay: 100, head: 10000, scoreLow: 1, scoreHigh: 9, holdDays: 730, score: 0.5 } as const;
export const READ = { page: 1000, most: 20000, days: 14, month: 30, week: 7, lines: 200, recent: 12 } as const;
export const PERCENT = 100;
export const CENTS = 100;
