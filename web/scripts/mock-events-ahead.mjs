// The records keep rodeos months ahead, and answer the newest 40 first: ask for barrel races with no year and all 40 are still to come (made-up names).
const NEXT_YEAR = new Date().getFullYear() + 1;
const day = (i) => String((i % 28) + 1).padStart(2, "0");
export const eventsAhead = (rodeo) => Array.from({ length: 40 }, (_, i) => ({ ...rodeo, ref: `ahead-${i}`, name: `Sample Rodeo ${i + 1}`, start_date: `${NEXT_YEAR}-09-${day(i)}`, end_date: null, results: null, money: null }));
