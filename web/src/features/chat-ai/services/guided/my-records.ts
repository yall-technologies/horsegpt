// Reads the member's own records for the answer cards, with their own sign-in, side by side, only what the message needs.
import "server-only";
import { listHorses, listCareRecords } from "@/lib/data/care";
import { calendarRangeCached, listCalendar } from "@/lib/data/calendar";
import { listReadings } from "@/lib/data/health";
import { getHorse } from "@/lib/data/horses";
import { listExpenses } from "@/lib/data/money";
import { listGoals, listLogs } from "@/lib/data/ride";
import { listStock, recentUse } from "@/lib/data/stock";
import { addDays, ymdIn } from "@/lib/care-dates";
import { horsesIn } from "@core/ai/guided";
import { readAsk } from "../../domain/guided/cards/ask";
import { FIRST_DAY, LAST_DAY, part, ROW_LIMIT, type CalendarEntry, type MyRecords } from "../../domain/guided/records";

const YEAR = 365, RANGE_STEP = 390, DAY_MS = 86_400_000, EDGE_DAYS = 2;
const CARE_ASK = 2000, RIDE_ASK = 2000, GOAL_LIMIT = 200, READING_LIMIT = 500, MOST_HORSES = 20;

type Row = { event_id: string; occurs_at: string; title: string; kind: string; area_code: string; animal_id: string | null; status: string; record_kind: string | null };

/** A year each way. Open dates come with every horse they cover; the plain range adds the done ones and shows a cut read. */
async function calendar(today: string, tz: string): Promise<NonNullable<MyRecords["calendar"]>> {
  const start = addDays(today, -YEAR), end = addDays(today, YEAR);
  const lo = Date.parse(`${start}T00:00:00Z`), hi = Date.parse(`${addDays(end, EDGE_DAYS)}T00:00:00Z`), step = RANGE_STEP * DAY_MS;
  const windows = Array.from({ length: Math.ceil((hi - lo) / step) }, (_, i) => calendarRangeCached({
    p_from: new Date(lo + i * step).toISOString(), p_to: new Date(Math.min(lo + (i + 1) * step, hi)).toISOString(), p_barn: null, p_animals: null, p_areas: null,
  }));
  const [open, ...raw] = await Promise.all([listCalendar(today, end, tz, {}, { includeOverdue: true }), ...windows]);
  const rows = raw.flatMap((r) => (r.data ?? []) as Row[]);
  const kinds = new Map(rows.map((r) => [r.event_id, r.record_kind]));
  const entries: CalendarEntry[] = [
    ...open.rows.map((o) => ({ id: o.id, title: o.title, kind: o.kind, area: o.area, on: o.on, status: "open" as const, recordKind: kinds.get(o.id) ?? null, horseIds: o.animalIds })),
    ...rows.filter((r) => r.status === "done").map((r) => ({ id: r.event_id, title: r.title, kind: r.kind, area: r.area_code, on: ymdIn(r.occurs_at, tz), status: "done" as const, recordKind: r.record_kind, horseIds: r.animal_id ? [r.animal_id] : [] })),
  ];
  return { rows: entries, failed: open.failed || raw.some((r) => r.error), cut: raw.some((r) => (r.data?.length ?? 0) >= ROW_LIMIT), start, end };
}

export async function loadMyRecords(message: string, before: string, today: string, tz: string): Promise<MyRecords> {
  const asks = [readAsk(message, today), readAsk(before, today)];
  const subjects = new Set(asks.flatMap((a) => a.subjects)), period = asks[0]!.period;
  const wants = (...names: typeof asks[number]["subjects"]) => names.some((n) => subjects.has(n));
  const horsesRead = listHorses();
  /** The horses a per-horse read is for: the ones named, or the only one. */
  const asked = horsesRead.then((h) => {
    const named = [message, before].flatMap((text) => {
      const found = horsesIn(text, h.rows);
      return [...found.found.map((f) => f.horse), ...found.unclear.flatMap((u) => u.horses)];
    });
    return [...new Set(named.length ? named : h.rows)].slice(0, MOST_HORSES);
  });
  const [horses, care, dates, vitals, parents, expenses, rides, goals, stock, use] = await Promise.all([
    horsesRead,
    wants("care", "vitals") ? listCareRecords({ limit: CARE_ASK }) : null,
    wants("care", "calendar") ? calendar(today, tz) : null,
    wants("vitals") ? asked.then((list) => Promise.all(list.map(async (h) => {
      const r = await listReadings(h.id);
      return [h.id, part(r.rows, r.state === "error", READING_LIMIT)] as const;
    }))) : null,
    wants("details") ? asked.then((list) => Promise.all(list.map(async (h) => {
      const { horse } = await getHorse(`a-${h.id}`);
      return [h.id, { sire: horse?.sire ?? null, dam: horse?.dam ?? null, failed: !horse }] as const;
    }))) : null,
    wants("money") ? listExpenses(period?.start ?? FIRST_DAY, period?.end ?? LAST_DAY) : null,
    wants("rides") ? listLogs({ from: period?.start ?? FIRST_DAY, limit: RIDE_ASK }) : null,
    wants("goals") ? listGoals() : null,
    wants("stock") ? listStock() : null,
    wants("stock") ? recentUse(addDays(today, -YEAR)) : null,
  ]);
  return {
    horses: part(horses.rows, horses.failed),
    care: care ? part(care.rows, care.failed) : undefined,
    calendar: dates ?? undefined,
    vitals: vitals ? Object.fromEntries(vitals) : undefined,
    parents: parents ? Object.fromEntries(parents) : undefined,
    expenses: expenses ? { ...part(expenses.rows, expenses.state === "error"), start: period?.start ?? FIRST_DAY, end: period?.end ?? LAST_DAY } : undefined,
    rides: rides ? { ...part(rides.rows, rides.failed), start: period?.start ?? FIRST_DAY, end: LAST_DAY } : undefined,
    goals: goals ? part(goals.rows, goals.failed, GOAL_LIMIT) : undefined,
    stock: stock ? part(stock.rows, stock.state === "error") : undefined,
    stockUse: use ? { ...part(use.rows, use.state === "error"), start: addDays(today, -YEAR), end: LAST_DAY } : undefined,
  };
}
