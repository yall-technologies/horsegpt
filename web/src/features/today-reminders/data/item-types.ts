// One calendar item with everything its screen shows, as calendar_item returns it.
import type { HorseGroup } from "../../../../lib/horse-groups";
import type { RepeatPlan } from "../domain/repeat-plan";

export type { HorseGroup };
export type Named = { id: string; name: string };
export type ItemAlert = { minutes: number; channel: "app" | "email"; until_done: boolean };
export type PastDate = { at: string; status: "done" | "skipped"; by: string | null; done_at: string | null; note: string | null; record_id: string | null };
export type ItemDetail = {
  id: string; title: string; notes: string | null; kind: string; area: string; recordKind: string | null;
  /** The planned date (what Done, Skip and Move need) and the date it shows on after any move. */
  occursAt: string; at: string; endsAt: string | null; startsAt: string; moved: boolean; allDay: boolean; tz: string;
  status: "open" | "done" | "skipped" | "removed"; doneAt: string | null; doneBy: string | null; note: string | null;
  /** This day was changed on its own: the item in its place, without an id when the member can't see that one. */
  replaced: { id: string | null } | null;
  repeat: RepeatPlan; visibility: "private" | "shared"; barnId: string | null; barn: string | null; mine: boolean; addedBy: string | null;
  sourceTable: string | null; sourceId: string | null; canChange: boolean; canDo: boolean; horses: Named[]; people: Named[];
  usualNext: string | null; next: string[]; missed: number; alerts: ItemAlert[]; history: PastDate[];
};

export type ItemRow = {
  id: string; title: string; notes: string | null; kind: string; area: string; record_kind: string | null; occurs_at: string; at: string; ends_at: string | null; starts_at: string;
  moved: boolean; all_day: boolean; tz: string; status: ItemDetail["status"]; done_at: string | null; done_by: string | null; note: string | null; replaced?: { id: string | null } | null;
  repeat_freq: RepeatPlan["freq"]; repeat_interval: number; repeat_byday: number[] | null; repeat_count: number | null; repeat_until: string | null; repeat_after_done_days: number | null;
  visibility: "private" | "shared"; barn_id: string | null; barn: string | null; mine: boolean; added_by: string | null; source_table: string | null; source_id: string | null;
  can_change: boolean; can_do: boolean; horses: Named[]; people: Named[]; usual_next: string | null; next: string[]; missed: number; alerts: ItemAlert[]; history: PastDate[];
};

export const toDetail = (r: ItemRow): ItemDetail => ({
  id: r.id, title: r.title, notes: r.notes, kind: r.kind, area: r.area, recordKind: r.record_kind, occursAt: r.occurs_at, at: r.at, endsAt: r.ends_at, startsAt: r.starts_at,
  moved: r.moved, allDay: r.all_day, tz: r.tz, status: r.status, doneAt: r.done_at, doneBy: r.done_by, note: r.note, replaced: r.replaced ?? null,
  repeat: { freq: r.repeat_freq, interval: r.repeat_interval, byday: r.repeat_byday ?? [], count: r.repeat_count, until: r.repeat_until, afterDoneDays: r.repeat_after_done_days },
  visibility: r.visibility, barnId: r.barn_id, barn: r.barn, mine: r.mine, addedBy: r.added_by, sourceTable: r.source_table, sourceId: r.source_id, canChange: r.can_change, canDo: r.can_do,
  horses: r.horses, people: r.people, usualNext: r.usual_next, next: r.next, missed: r.missed, alerts: r.alerts, history: r.history,
});

/** The barns and people a form can pick, with who may be given a job there. */
export type BarnChoice = { id: string; name: string; people: Named[] };
/** One kind of reminder from Admin's list: what it's called, its area, and the calendar kind it is saved with. */
export type ReminderType = { name: string; area: string; kind: string };
export type FormChoices = { horses: Named[]; barns: BarnChoice[]; types?: ReminderType[]; groups?: HorseGroup[] };
