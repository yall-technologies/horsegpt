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
import { readAsk } from "../../domain/guided/cards/ask";
import { asksCost } from "../../domain/guided/cards/cost";
import type { Subject } from "../../domain/guided/cards/words";
import { horsesMeant, namedIn } from "../../domain/guided/cards/index";
import { searchable } from "../../domain/guided/cards/search";
import { tidy } from "../../domain/guided/cards/tidy";
import { unknownWords } from "../../domain/guided/cards/unknown";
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

/** A word no card knows may stand in their own notes, so every part with words in it is read. */
function strange(message: string, today: string, horses: MyRecords["horses"]): boolean {
  const said = tidy(message, horses.rows);
  return unknownWords(said, namedIn(said, { horses }).spans, readAsk(said, today), { horses }).words.some(searchable);
}

export async function loadMyRecords(message: string, before: string, today: string, tz: string, extra: readonly Subject[] = []): Promise<MyRecords> {
  const read = await listHorses(), mine = part(read.rows, read.failed);
  const search = strange(message, today, mine) || (before !== "" && strange(before, today, mine));
  // The same words the cards read: slang written out, slips put right.
  const asks = [message, before].map((text) => readAsk(tidy(text, mine.rows), today));
  const subjects = new Set([...asks.flatMap((a) => a.subjects), ...extra, ...(asksCost(message) ? ["money" as const] : [])]), period = asks[0]!.period;
  const wants = (...names: typeof asks[number]["subjects"]) => names.some((n) => subjects.has(n));
  /** The horses a per-horse read is for: the ones named or described, or all of them. */
  const named = [message, before].flatMap((text) => horsesMeant(text, { horses: mine }));
  const asked = [...new Set(named.length ? named : mine.rows)].slice(0, MOST_HORSES);
  // "More than last month" needs both stretches.
  const spentIn = search || !period ? null : { start: asks[0]!.against?.start ?? period.start, end: period.end }, riddenFrom = (search ? undefined : period?.start) ?? FIRST_DAY;
  const [care, dates, vitals, parents, expenses, rides, goals, stock, use] = await Promise.all([
    search || wants("care", "vitals") ? listCareRecords({ limit: CARE_ASK }) : null,
    search || wants("care", "calendar") ? calendar(today, tz) : null,
    wants("vitals") ? Promise.all(asked.map(async (h) => {
      const r = await listReadings(h.id);
      return [h.id, part(r.rows, r.state === "error", READING_LIMIT)] as const;
    })) : null,
    wants("details") ? Promise.all(asked.map(async (h) => {
      const { horse } = await getHorse(`a-${h.id}`);
      return [h.id, { sire: horse?.sire ?? null, dam: horse?.dam ?? null, failed: !horse }] as const;
    })) : null,
    search || wants("money") ? listExpenses(spentIn?.start ?? FIRST_DAY, spentIn?.end ?? LAST_DAY) : null,
    search || wants("rides") ? listLogs({ from: riddenFrom, limit: RIDE_ASK }) : null,
    wants("goals") ? listGoals() : null,
    wants("stock") ? listStock() : null,
    wants("stock") ? recentUse(addDays(today, -YEAR)) : null,
  ]);
  return {
    horses: mine,
    care: care ? part(care.rows, care.failed) : undefined,
    calendar: dates ?? undefined,
    vitals: vitals ? Object.fromEntries(vitals) : undefined,
    parents: parents ? Object.fromEntries(parents) : undefined,
    expenses: expenses ? { ...part(expenses.rows, expenses.state === "error"), start: spentIn?.start ?? FIRST_DAY, end: spentIn?.end ?? LAST_DAY } : undefined,
    rides: rides ? { ...part(rides.rows, rides.failed), start: riddenFrom, end: LAST_DAY } : undefined,
    goals: goals ? part(goals.rows, goals.failed, GOAL_LIMIT) : undefined,
    stock: stock ? part(stock.rows, stock.state === "error") : undefined,
    stockUse: use ? { ...part(use.rows, use.state === "error"), start: addDays(today, -YEAR), end: LAST_DAY } : undefined,
  };
}
