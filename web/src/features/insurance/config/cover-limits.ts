// Fixed sizes the insurance screens use. Anything a person might want to change is an Admin setting instead (core/policy/settings-insurance.ts).
export const BOXES = { company: 120, number: 60, agent: 160, phone: 40, claim: 500, notes: 1000, coverNote: 200, happened: 200, packetNote: 2000, quote: 1000, reach: 200, answer: 2000, stamp: 40 } as const;
export const SHOWN = { papers: 60, records: 200, costs: 200, agents: 100, quotes: 100, clocks: 50 } as const;
export const LINK_CODE = 64;
export const HOUR_MS = 3_600_000;
export const DAY_HOURS = 24;
export const PAPER_SECONDS = 600;
