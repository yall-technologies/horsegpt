// What this device remembers about visits: the first day and the last day it was used signed in, as "first.last".
export type Visit = { memory: string; daysSinceFirst: number | null };

/** The new memory, and how many days after the first visit this is; null when today isn't a return. */
export function returnVisit(memory: string | null, today: number): Visit {
  const [first, last] = (memory ?? "").split(".").map(Number);
  if (!first || !last || last > today) return { memory: `${today}.${today}`, daysSinceFirst: null };
  return { memory: `${first}.${today}`, daysSinceFirst: today > last ? today - first : null };
}
