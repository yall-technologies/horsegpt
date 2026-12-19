import "server-only";
import { addCareRecord, listHorses, callName } from "./care";
import { listCalendar } from "./calendar";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { addDays, todayIn, zonedToUtc } from "@/lib/care-dates";
import { buildDueList, categoryOf, rollNext, type Category, type DueItem, type LastRecord } from "@/lib/due-rules";
import { getTz } from "@core/config/tz";

// The one Due soon list. Reads the calendar (calendar_range through listCalendar) and the latest care records of each kind, then:
//   mark done  -> calendar_complete('done') closes that date and writes the record; if the date had no record kind, the app writes the record;
//                 the next due date is rolled forward (a new calendar item with the member's same reminders)
//   snooze     -> calendar_complete('move') moves that date; a worked-out date (nothing booked yet) is booked on the new day instead
// Care record kinds used: vaccine, deworm, fecal_count, coggins (area travel), farrier, dental.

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
    sb.from("care_records").select("animal_id,kind,occurred_on,next_due_on,expires_on,title,details").in("kind", ["vaccine", "deworm", "coggins", "farrier", "dental"]).order("occurred_on", { ascending: false }).limit(3000))]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const cat: Record<string, Category> = { vaccine: "vaccine", deworm: "deworm", coggins: "coggins", farrier: "farrier", dental: "dental" };
  return r.rows.filter((x) => names.has(x.animal_id)).map((x) => ({ horseId: x.animal_id, horseName: names.get(x.animal_id)!, category: cat[x.kind] ?? "other", kind: String(x.details?.vaccine_key ?? x.kind),
    on: x.occurred_on, nextDueOn: x.next_due_on, expiresOn: x.expires_on, title: x.title ?? "" }));
}

export type DueRowData = DueItem & { startsAt: string | null; allDay: boolean };
export async function dueList(): Promise<{ items: DueRowData[]; failed: boolean; today: string; tz: string }> {
  const tz = await getTz();
  const today = todayIn(tz);
  const [cal, last, horses] = await Promise.all([listCalendar(today, addDays(today, 90), tz, {}, { includeOverdue: true }), lastRecords(), listHorses()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  // A barn-wide daily chore appears every day: keep only its next date (listCalendar marks it `next`).
  const items = buildDueList(cal.rows.map((o) => ({ id: o.id, animalId: o.animalId, area: o.area, kind: o.kind, title: o.title, on: o.on, startsAt: o.startsAt, occursAt: o.occursAt, next: o.next, sourceKind: o.sourceKind, allDay: o.allDay })), last, names, today);
  const meta = new Map(cal.rows.map((o) => [`c:${o.id}:${o.on}`, o]));
  return { items: items.map((i) => ({ ...i, startsAt: meta.get(i.key)?.startsAt ?? null, allDay: meta.get(i.key)?.allDay ?? true })), failed: cal.failed, today, tz };
}

async function copyReminders(fromEvent: string | null, toEvent: string | null) {
  if (!fromEvent || !toEvent) return;
  const { sb, userId } = await db();
  if (!userId) return;
  const r = await sb.from("event_reminders").select("minutes_before,channel").eq("event_id", fromEvent).eq("user_id", userId);
  for (const ch of ["app", "email"] as const) {
    const mins = ((r.data ?? []) as { minutes_before: number; channel: string }[]).filter((x) => x.channel === ch).map((x) => x.minutes_before);
    if (mins.length) await sb.rpc("calendar_set_reminders", { p_event: toEvent, p_minutes: mins, p_channel: ch });
  }
}

export type DoneIn = { eventId: string | null; occursAt: string | null; horseId: string | null; category: Category; title: string; date: string; product: string | null; note: string | null; customDays: number | null };

/** Mark a due item done on `date`: close the booked date, log the record, roll the next due date. Words for the screen come back in `words`. */
export async function markDone(d: DoneIn): Promise<Saved<{ words: string; nextOn: string | null }>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const tz = await getTz();
  const next = rollNext(d.category, d.date, d.customDays);
  const by = BY_CATEGORY[d.category];
  let wroteRecord = false;
  if (d.eventId && d.occursAt) {
    const { data, error } = await sb.rpc("calendar_complete", { p_event: d.eventId, p_occurs_at: d.occursAt, p_action: "done", p_note: d.note,
      p_details: { ...(d.product ? { product: d.product } : {}), ...(d.note ? { findings: d.note } : {}) } });
    if (error) return savedError(error, "markDone");
    const rec = (data as { record_id?: string | null } | null)?.record_id ?? null;
    if (rec) {
      wroteRecord = true;
      if (next && by && d.horseId) {
        // The record the calendar wrote carries the next due date, and a new calendar item books it.
        await sb.from("care_records").update({ next_due_on: next, occurred_on: d.date }).eq("id", rec);
        const ins = await sb.from("calendar_events").insert({ animal_id: d.horseId, area_code: by.area, kind: "due", title: d.title.slice(0, 200), starts_at: zonedToUtc(next, null, tz), all_day: true, tz,
          record_kind: by.dbKind, source_table: "care_records", source_id: rec, visibility: "shared" }).select("id").single();
        if (!ins.error) await copyReminders(d.eventId, (ins.data as { id: string }).id);
        return { ok: true, id: { words: `Done. Next one is due ${next}.`, nextOn: next } };
      }
    }
  }
  if (!wroteRecord && by && d.horseId) {
    const rec = await addCareRecord({ animalId: d.horseId, area: by.area, kind: by.appKind, title: d.product ? `${d.product}` : by.label, date: d.date,
      details: { ...(d.product ? { product: d.product } : {}), ...(d.note ? { findings: d.note } : {}) }, nextDueOn: next });
    if (!rec.ok) return { ok: false, error: rec.error };
    if (next) {
      const ev = await sb.from("care_records").select("calendar_event_id").eq("id", rec.id).maybeSingle();
      await copyReminders(d.eventId, (ev.data as { calendar_event_id: string | null } | null)?.calendar_event_id ?? null);
    }
    return { ok: true, id: { words: next ? `Logged. Next one is due ${next}.` : "Logged.", nextOn: next } };
  }
  return { ok: true, id: { words: "Done.", nextOn: null } };
}

/** Push a due item to a later day. A booked date is moved; a worked-out one is booked on that day. */
export async function snooze(d: { eventId: string | null; occursAt: string | null; startsAt: string | null; horseId: string | null; category: Category; title: string; toYmd: string; allDay: boolean }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const tz = await getTz();
  if (d.eventId && d.occursAt) {
    const moveTo = d.allDay || !d.startsAt ? zonedToUtc(d.toYmd, null, tz) : new Date(Date.parse(d.startsAt) + (Date.parse(`${d.toYmd}T00:00:00Z`) - Date.parse(`${new Date(d.startsAt).toISOString().slice(0, 10)}T00:00:00Z`))).toISOString();
    const { error } = await sb.rpc("calendar_complete", { p_event: d.eventId, p_occurs_at: d.occursAt, p_action: "move", p_move_to: moveTo });
    return error ? savedError(error, "snooze") : { ok: true, id: d.eventId };
  }
  const by = BY_CATEGORY[d.category];
  if (!by || !d.horseId) return { ok: false, error: "That one can't be snoozed." };
  const ins = await sb.from("calendar_events").insert({ animal_id: d.horseId, area_code: by.area, kind: "due", title: d.title.slice(0, 200), starts_at: zonedToUtc(d.toYmd, null, tz), all_day: true, tz,
    record_kind: by.dbKind, visibility: "shared" }).select("id").single();
  return ins.error ? savedError(ins.error, "snooze") : { ok: true, id: (ins.data as { id: string }).id };
}

export { categoryOf };
