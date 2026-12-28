// What the form shows first: an empty new date, or the item being changed.
import { ymdIn } from "@/lib/care-dates";
import type { ItemDetail } from "../../data/item-types";
import type { DaysheetRules } from "../../config/daysheet-defaults";
import { NO_REPEAT, type RepeatPlan } from "../../domain/repeat-plan";
import { clockIn } from "../../domain/when";

export type StartValues = {
  title: string; notes: string; area: string; date: string; time: string; endDate: string; endTime: string; repeat: RepeatPlan; horses: string[]; barnId: string; people: string[];
  isPrivate: boolean; alerts: number[]; app: boolean; email: boolean; untilDone: boolean;
};

export const newValues = (o: { date: string; area?: string; horse?: string | null; isPrivate?: boolean; time?: string }, rules: DaysheetRules): StartValues => ({
  title: "", notes: "", area: o.area ?? "calendar", date: o.date, time: o.time ?? "", endDate: "", endTime: "", repeat: NO_REPEAT, horses: o.horse ? [o.horse] : [], barnId: "", people: [],
  isPrivate: o.isPrivate ?? false, alerts: [o.time ? rules.defaultAlertMinutes : rules.defaultAlertDayMinutes], app: true, email: false, untilDone: false,
});

export function valuesOf(i: ItemDetail, tz: string): StartValues {
  const date = ymdIn(i.at, tz), end = i.endsAt && i.endsAt !== i.at ? i.endsAt : null;
  const endDate = end ? ymdIn(end, tz) : "";
  return {
    title: i.title, notes: i.notes ?? "", area: i.area, date, time: i.allDay ? "" : clockIn(i.at, tz), endDate: endDate === date ? "" : endDate, endTime: end && !i.allDay ? clockIn(end, tz) : "",
    repeat: i.repeat, horses: i.horses.map((h) => h.id), barnId: i.barnId ?? "", people: i.people.map((p) => p.id), isPrivate: i.visibility === "private",
    alerts: [...new Set(i.alerts.map((a) => a.minutes))], app: !i.alerts.length || i.alerts.some((a) => a.channel === "app"), email: i.alerts.some((a) => a.channel === "email"), untilDone: i.alerts.some((a) => a.until_done),
  };
}
