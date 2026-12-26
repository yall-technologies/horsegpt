// Something that repeats and was missed shows once, with how many times, not as one row for each day.
export type Missable = { id: string; on: string; repeatRule: string | null };

export function foldMissed<T extends Missable & { missed?: number }>(overdue: T[]): (T & { missed: number })[] {
  const byId = new Map<string, T & { missed: number }>();
  const out: (T & { missed: number })[] = [];
  for (const o of overdue) {
    const cur = o.repeatRule ? byId.get(o.id) : undefined;
    if (cur) { cur.missed++; continue; }
    const row = { ...o, missed: o.missed ?? 1 };
    out.push(row);
    if (o.repeatRule) byId.set(o.id, row);
  }
  return out;
}

/** "Missed 5 times since Dec 20" needs the count; one miss reads like any other overdue date. */
export const isFolded = (o: { missed?: number }) => (o.missed ?? 1) > 1;

/** Something that repeats shows once among the days to come, on its next day. */
export function foldRepeats<T extends Missable>(ahead: T[]): T[] {
  const seen = new Set<string>();
  return ahead.filter((o) => !o.repeatRule || (!seen.has(o.id) && !!seen.add(o.id)));
}

/** A list that runs from overdue into the days ahead, with each repeating item once before today and once after. */
export const foldList = <T extends Missable & { endsOn: string; missed?: number }>(items: T[], today: string): (T & { missed?: number })[] =>
  [...foldMissed(items.filter((o) => o.endsOn < today)), ...foldRepeats(items.filter((o) => o.endsOn >= today))];
