// A calendar date saved for the whole barn whose title names some of the horses is about those horses only.
import { horsesIn } from "../pieces/index.ts";
import type { MyRecords } from "../records.ts";

/** "Farrier - Smoke and the rest" is still everyone. */
const EVERYONE = /\b(?:all|every\w*|rest|others?|both|barn|whole|herd|each|etc)\b/i;

export function withTitleHorses(records: MyRecords): MyRecords {
  const { calendar } = records;
  if (!calendar?.rows.some((e) => !e.horseIds.length)) return records;
  const rows = calendar.rows.map((e) => {
    if (e.horseIds.length || EVERYONE.test(e.title)) return e;
    const { found, unclear } = horsesIn(e.title, records.horses.rows, []);
    return found.length && !unclear.length ? { ...e, horseIds: [...new Set(found.map((f) => f.horse.id))] } : e;
  });
  return { ...records, calendar: { ...calendar, rows } };
}
