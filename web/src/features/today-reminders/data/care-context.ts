import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { listCareRecords, listHelperAnswers, listHorses } from "@/lib/data/care";
import { callNames } from "../domain/call-names";
import { listCalendar } from "./calendar-read";

const CARE_RECORD_LIMIT = 1000;
const DEFAULT_CONTEXT_DAYS = 365;

export async function careContext(opts: { days?: number; horseId?: string } = {}) {
  const tz = await getTz();
  const today = todayIn(tz);
  const [horses, records, items, answers] = await Promise.all([
    listHorses(),
    listCareRecords({ horseId: opts.horseId, limit: CARE_RECORD_LIMIT }),
    listCalendar(today, addDays(today, opts.days ?? DEFAULT_CONTEXT_DAYS), tz, opts.horseId ? { horseIds: [opts.horseId] } : {}, { includeOverdue: true }),
    listHelperAnswers(),
  ]);
  const names = callNames(horses.rows);
  return {
    tz, today, horses: horses.rows, names, records: records.rows, items: items.rows, answers: answers.rows,
    failed: horses.failed || records.failed || items.failed,
  };
}
