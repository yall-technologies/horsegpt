// Pure parsers for reminder and due-item forms. Unit-tested; the server actions call these before any write.
import { addDays, isYmd } from "../../../../lib/care-dates.ts";
import { DAYSHEET_DEFAULTS, reminderLeadMinutes, type DaysheetRules } from "../config/daysheet-defaults.ts";
import { snoozeTo, type Category } from "./due-rules.ts";

export type ParseFail = { ok: false; message: string };
export type ParseOk<T> = { ok: true; value: T };

const UUID = /^[0-9a-f-]{36}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const CATS: Category[] = ["vaccine", "deworm", "farrier", "dental", "coggins", "medicine", "chore", "gear", "other"];
const TITLE_MAX = 200;
const NOTE_MAX = 300;
const PRODUCT_MAX = 120;
const NOTES_MAX = 500;
const CUSTOM_DAYS_MAX = 1500;
const ID_MAX = 40;
const DATE_MAX = 10;
const TIME_MAX = 5;
const DAYS_MAX = 4;
const SNOOZE_DAYS_MAX = 3;
const CHANNEL_MAX = 8;
const WHEN_MAX = 8;
const CATEGORY_MAX = 12;

export const isUuid = (s: string) => UUID.test(s);
export const clip = (s: string, max: number) => s.trim().slice(0, max);

export function parseDismiss(id: string): ParseOk<{ id: string }> | ParseFail {
  const v = clip(id, ID_MAX);
  if (!isUuid(v)) return { ok: false, message: "That reminder isn't there any more." };
  return { ok: true, value: { id: v } };
}

export function parseSetReminder(input: { event: string; when: string; channel: string }, rules: DaysheetRules = DAYSHEET_DEFAULTS): ParseOk<{ event: string; minutes: number[]; channel: "app" | "email"; channels: ("app" | "email")[] }> | ParseFail {
  const event = clip(input.event, ID_MAX);
  if (!isUuid(event)) return { ok: false, message: "Pick a date to be reminded about." };
  const when = clip(input.when, WHEN_MAX);
  // "none" stops every reminder set for this date.
  const minutes = when === "none" ? [] : reminderLeadMinutes(when, rules);
  if (!minutes || (minutes.length === 0 && when !== "none")) return { ok: false, message: "Pick when to remind you." };
  const by = clip(input.channel, CHANNEL_MAX);
  const channel = by === "email" ? "email" : "app";
  return { ok: true, value: { event, minutes, channel, channels: by === "both" ? ["app", "email"] : [channel] } };
}

export function parseMarkDone(input: {
  category: string; event: string; occurs: string; horse: string; date: string; days: string; title: string; product: string; note: string; today: string;
}): ParseOk<{ category: Category; eventId: string | null; occursAt: string | null; horseId: string | null; date: string; customDays: number | null; title: string; product: string | null; note: string | null }> | ParseFail {
  const category = clip(input.category, CATEGORY_MAX) as Category;
  if (!CATS.includes(category)) return { ok: false, message: "That item is gone. Reload the page." };
  const eventId = clip(input.event, ID_MAX);
  const horseId = clip(input.horse, ID_MAX);
  if ((eventId && !isUuid(eventId)) || (horseId && !isUuid(horseId))) return { ok: false, message: "That item is gone. Reload the page." };
  const date = clip(input.date, DATE_MAX) || input.today;
  if (!isYmd(date) || date > addDays(input.today, 1)) return { ok: false, message: "Pick the day it was done. It can't be in the future." };
  const days = Number(clip(input.days, DAYS_MAX));
  const occurs = clip(input.occurs, ID_MAX);
  return {
    ok: true,
    value: {
      category, eventId: eventId || null, occursAt: occurs && !Number.isNaN(Date.parse(occurs)) ? occurs : null, horseId: horseId || null,
      date, customDays: Number.isFinite(days) && days > 0 ? Math.min(days, CUSTOM_DAYS_MAX) : null,
      title: clip(input.title, TITLE_MAX) || "Care item", product: clip(input.product, PRODUCT_MAX) || null, note: clip(input.note, NOTE_MAX) || null,
    },
  };
}

export function parseSnooze(input: {
  category: string; event: string; horse: string; occurs: string; starts: string; days: string; title: string; allDay: boolean; today: string;
}, rules: DaysheetRules = DAYSHEET_DEFAULTS): ParseOk<{ category: Category; eventId: string | null; horseId: string | null; occursAt: string | null; startsAt: string | null; title: string; toYmd: string; allDay: boolean }> | ParseFail {
  const category = clip(input.category, CATEGORY_MAX) as Category;
  if (!CATS.includes(category)) return { ok: false, message: "That item is gone. Reload the page." };
  const eventId = clip(input.event, ID_MAX);
  const horseId = clip(input.horse, ID_MAX);
  if ((eventId && !isUuid(eventId)) || (horseId && !isUuid(horseId))) return { ok: false, message: "That item is gone. Reload the page." };
  const n = Number(clip(input.days, SNOOZE_DAYS_MAX)) || 1;
  return {
    ok: true,
    value: {
      category, eventId: eventId || null, horseId: horseId || null, occursAt: clip(input.occurs, ID_MAX) || null, startsAt: clip(input.starts, ID_MAX) || null,
      title: clip(input.title, TITLE_MAX) || "Care item", toYmd: snoozeTo(input.today, n, rules.snoozeMaxDays), allDay: input.allDay,
    },
  };
}

export function parseOwnReminder(input: {
  title: string; date: string; time: string; about: string; notes: string; when: string; channel: string; today: string;
}, rules: DaysheetRules = DAYSHEET_DEFAULTS): ParseOk<{ title: string; date: string; time: string; horseId: string | null; notes: string | null; minutes: number[]; channel: "app" | "email" }> | ParseFail {
  const title = clip(input.title, TITLE_MAX);
  if (!title) return { ok: false, message: "Type what to remind you about." };
  const date = clip(input.date, DATE_MAX);
  if (!isYmd(date) || date < input.today) return { ok: false, message: "Pick today or a day coming up." };
  const time = clip(input.time, TIME_MAX);
  if (time && !TIME.test(time)) return { ok: false, message: "That time doesn't look right." };
  const about = clip(input.about, ID_MAX);
  const horseId = about && about !== "me" ? about : null;
  if (horseId && !isUuid(horseId)) return { ok: false, message: "Pick who the reminder is for." };
  const minutes = reminderLeadMinutes(clip(input.when, WHEN_MAX), rules) ?? [];
  return {
    ok: true,
    value: { title, date, time, horseId, notes: clip(input.notes, NOTES_MAX) || null, minutes: time ? minutes : minutes.filter((m) => m >= rules.reminderDayMinutes), channel: clip(input.channel, CHANNEL_MAX) === "email" ? "email" : "app" },
  };
}
