import "server-only";
import { addCareRecord, listHorses, callName } from "@/lib/data/care";
import { db, type Saved } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { addDays, shortDate, todayIn, ymdIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { buildDueList, categoryOf, rollNext, type Category, type DueItem, type LastRecord } from "../domain/due-rules";
import { loadDaysheetRules } from "./load-daysheet-rules";
import { eventZones } from "./calendar-range";
import { listCalendar } from "./calendar-read";
import { TITLE_MAX } from "./calendar-types";
import { addCalendarItem } from "./calendar-write";
import { completeItem, moveItem } from "./item-done";

const LAST_RECORD_LIMIT = 3000;
const BY_CATEGORY: Partial<Record<Category, { area: "vaccines" | "farrier" | "dental" | "travel"; dbKind: string; appKind: string; label: string }>> = {
  vaccine: { area: "vaccines", dbKind: "vaccine", appKind: "vaccine", label: "Vaccine" },
  deworm: { area: "vaccines", dbKind: "deworm", appKind: "deworm", label: "Deworming" },
  farrier: { area: "farrier", dbKind: "farrier", appKind: "trim", label: "Farrier visit" },
  dental: { area: "dental", dbKind: "dental", appKind: "dental_exam", label: "Dental exam" },
  coggins: { area: "travel", dbKind: "coggins", appKind: "coggins", label: "Coggins test" },
};
export const canLog = (c: Category) => c in BY_CATEGORY;

export async function lastRecords(): Promise<LastRecord[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const [horses, r] = await Promise.all([listHorses(), loadRows<{ animal_id: string; kind: string; occurred_on: string; next_due_on: string | null; expires_on: string | null; title: string | null; details: Record<string, unknown> | null }>(
    sb.from("care_records").select("animal_id,kind,occurred_on,next_due_on,expires_on,title,details").in("kind", ["vaccine", "deworm", "coggins", "farrier", "dental"]).order("occurred_on", { ascending: false }).limit(LAST_RECORD_LIMIT))]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const cat: Record<string, Category> = { vaccine: "vaccine", deworm: "deworm", coggins: "coggins", farrier: "farrier", dental: "dental" };
  return r.rows.filter((x) => names.has(x.animal_id)).map((x) => ({ horseId: x.animal_id, horseName: names.get(x.animal_id)!, category: cat[x.kind] ?? "other", kind: String(x.details?.vaccine_key ?? x.kind),
    on: x.occurred_on, nextDueOn: x.next_due_on, expiresOn: x.expires_on, title: x.title ?? "" }));
}

export type DueRowData = DueItem & { startsAt: string | null; allDay: boolean };
export async function dueList(): Promise<{ items: DueRowData[]; failed: boolean; today: string; tz: string }> {
  const tz = await getTz();
  const today = todayIn(tz);
  const rules = await loadDaysheetRules();
  const [cal, last, horses] = await Promise.all([listCalendar(today, addDays(today, rules.dueHorizonDays), tz, {}, { includeOverdue: true }), lastRecords(), listHorses()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const items = buildDueList(cal.rows.map((o) => ({ id: o.id, animalId: o.animalId, area: o.area, kind: o.kind, title: o.title, on: o.on, startsAt: o.startsAt, occursAt: o.occursAt, next: o.next, sourceKind: o.sourceKind, allDay: o.allDay })), last, names, today, rules);
  const meta = new Map(cal.rows.map((o) => [`c:${o.id}:${o.occursAt}`, o]));
  return { items: items.map((i) => ({ ...i, startsAt: meta.get(i.key)?.startsAt ?? null, allDay: meta.get(i.key)?.allDay ?? true })), failed: cal.failed, today, tz };
}

export type DoneIn = { eventId: string | null; occursAt: string | null; horseId: string | null; category: Category; title: string; date: string; product: string | null; note: string | null; customDays: number | null };

export async function markDone(d: DoneIn): Promise<Saved<{ words: string; nextOn: string | null }>> {
  const { userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const by = BY_CATEGORY[d.category];
  const rules = await loadDaysheetRules();
  if (d.eventId) {
    const r = await completeItem(d.eventId, d.occursAt, {
      note: d.note, product: d.product, doneOn: d.date, recordKind: by?.dbKind, ...(d.customDays ? { nextOn: rollNext(d.category, d.date, d.customDays, rules) } : {}),
    });
    return r.ok ? { ok: true, id: { words: r.words, nextOn: r.nextOn } } : r;
  }
  if (!by || !d.horseId) return { ok: false, error: "That one isn't on the calendar any more. Reload the page." };
  // Worked out from the last record, so there is no date to close: log it, and the record books the next one.
  const next = rollNext(d.category, d.date, d.customDays, rules);
  const rec = await addCareRecord({ animalId: d.horseId, area: by.area, kind: by.appKind, title: d.product || by.label, date: d.date,
    details: { ...(d.product ? { product: d.product } : {}), ...(d.note ? { findings: d.note } : {}) }, nextDueOn: next });
  if (!rec.ok) return { ok: false, error: rec.error };
  return { ok: true, id: { words: next ? `Logged. Next one is due ${shortDate(next, d.date)}.` : "Logged.", nextOn: next } };
}

export async function snooze(d: { eventId: string | null; occursAt: string | null; startsAt: string | null; horseId: string | null; category: Category; title: string; toYmd: string; allDay: boolean }): Promise<Saved> {
  const tz = await getTz();
  if (d.eventId && d.occursAt) {
    // An all-day date moves in the zone it was saved in, the same zone its day is read in.
    const savedTz = (await eventZones([d.eventId])).get(d.eventId)?.tz ?? tz;
    const moveTo = d.allDay || !d.startsAt ? zonedToUtc(d.toYmd, null, savedTz) : new Date(Date.parse(d.startsAt) + (Date.parse(`${d.toYmd}T00:00:00Z`) - Date.parse(`${ymdIn(d.startsAt, tz)}T00:00:00Z`))).toISOString();
    const r = await moveItem(d.eventId, d.occursAt, moveTo);
    return r.ok ? { ok: true, id: d.eventId } : r;
  }
  const by = BY_CATEGORY[d.category];
  if (!by || !d.horseId) return { ok: false, error: "That one can't be moved." };
  return addCalendarItem({ animalId: d.horseId, area: by.area, kind: by.appKind, title: d.title.slice(0, TITLE_MAX), startsAt: zonedToUtc(d.toYmd, null, tz), allDay: true });
}

export { categoryOf };
