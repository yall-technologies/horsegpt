import "server-only";
import { positiveHorses, withoutOldCoggins } from "@/lib/coggins-due";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { callName, listCareRecords, listHelperAnswers, listHorses } from "./care";
import { listCalendar } from "./calendar";

// What the care screens and helpers need together: horses, recent records, open calendar items
// (overdue and the next `days` days) and helper answers.
export async function careContext(opts: { days?: number; horseId?: string } = {}) {
  const tz = await getTz();
  const today = todayIn(tz);
  const [horses, records, items, answers] = await Promise.all([
    listHorses(),
    listCareRecords({ horseId: opts.horseId, limit: 1000 }),
    listCalendar(today, addDays(today, opts.days ?? 365), tz, opts.horseId ? { horseIds: [opts.horseId] } : {}, { includeOverdue: true }),
    listHelperAnswers(),
  ]);
  const tests = records.rows.flatMap((r) => (r.kind === "coggins" && r.animalId ? [{ horseId: r.animalId, on: r.date, result: r.details.result }] : []));
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  return {
    tz, today, horses: horses.rows, names, records: records.rows, items: withoutOldCoggins(items.rows, positiveHorses(tests)), answers: answers.rows,
    failed: horses.failed || records.failed || items.failed,
  };
}
