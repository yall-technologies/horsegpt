// The add and change form of a calendar item, from what the member typed to what the database keeps. Pure, unit-tested.
import { AREAS } from "../../../../lib/areas.ts";
import { isYmd, zonedToUtc } from "../../../../lib/care-dates.ts";
import { DAYSHEET_DEFAULTS, type DaysheetRules } from "../config/daysheet-defaults.ts";
import { clip, isUuid, type ParseFail, type ParseOk } from "./reminder-parse.ts";
import { NO_REPEAT, REPEAT_CHOICES, WEEKDAYS, type Freq, type RepeatChoice, type RepeatPlan } from "./repeat-plan.ts";
import { firstOn } from "./when.ts";

const TITLE_MAX = 200;
const NOTES_MAX = 2000;
const ID_MAX = 40;
const DATE_LEN = 10;
const TIME_LEN = 5;
const WORD_MAX = 12;
const NUMBER_MAX = 6;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EVERY_MAX = 520;
const AFTER_DONE_MAX = 3650;
const COUNT_MAX = 1000;
const HORSES_MAX = 200;
const PEOPLE_MAX = 20;
const ALERT_MINUTES_MAX = 525_600;

export type AlertPlan = { minutes: number[]; channels: ("app" | "email")[]; untilDone: boolean; people: boolean };
export type ItemValue = {
  title: string; notes: string | null; area: string; startsAt: string; endsAt: string | null; allDay: boolean; date: string; repeat: RepeatPlan;
  visibility: "private" | "shared"; barnId: string | null; people: string[]; horses: string[]; alerts: AlertPlan;
};
/** What a form or a URL gives us: the same calls FormData has, so tests can pass a plain map. */
export type Fields = { get(name: string): unknown; getAll(name: string): unknown[] };

const fail = (message: string): ParseFail => ({ ok: false, message });
const word = (f: Fields, name: string, max: number) => clip(String(f.get(name) ?? ""), max);
const ids = (f: Fields, name: string, max: number) => [...new Set(f.getAll(name).map((x) => clip(String(x), ID_MAX)).filter(isUuid))].slice(0, max);
const whole = (s: string, min: number, max: number) => { const n = Number(s); return s !== "" && Number.isInteger(n) && n >= min && n <= max ? n : null; };

function parseRepeatPlan(f: Fields, start: string): ParseOk<RepeatPlan> | ParseFail {
  const choice = (word(f, "repeat", WORD_MAX) || "none") as RepeatChoice;
  if (!REPEAT_CHOICES.some((c) => c.value === choice)) return fail("Pick how it repeats.");
  if (choice === "none") return { ok: true, value: NO_REPEAT };
  const every = whole(word(f, "every", NUMBER_MAX) || "1", 1, choice === "after_done" ? AFTER_DONE_MAX : EVERY_MAX);
  if (!every) return fail("How often it repeats needs a whole number, 1 or more.");
  if (choice === "after_done") return { ok: true, value: { ...NO_REPEAT, afterDoneDays: every } };
  const byday = choice === "weekly" ? [...new Set(f.getAll("byday").map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d < WEEKDAYS.length).sort((a, b) => a - b) : [];
  const ends = word(f, "ends", WORD_MAX);
  const until = word(f, "until", DATE_LEN);
  if (ends === "until" && (!isYmd(until) || until < start)) return fail("The last day has to be on or after the first one.");
  const count = whole(word(f, "count", NUMBER_MAX), 1, COUNT_MAX);
  if (ends === "count" && !count) return fail("Type how many times it happens, 1 or more.");
  return { ok: true, value: { freq: choice as Freq, interval: every, byday, count: ends === "count" ? count : null, until: ends === "until" ? until : null, afterDoneDays: null } };
}

export function parseAlerts(f: Fields, rules: DaysheetRules = DAYSHEET_DEFAULTS): ParseOk<AlertPlan> | ParseFail {
  const minutes = [...new Set(f.getAll("alert").map((x) => whole(clip(String(x), NUMBER_MAX), 0, ALERT_MINUTES_MAX)).filter((n): n is number => n !== null))];
  if (minutes.length > rules.alertsMax) return fail(`Set up to ${rules.alertsMax} alerts.`);
  const channels = (["app", "email"] as const).filter((c) => f.getAll("channel").map(String).includes(c));
  if (minutes.length && !channels.length) return fail("Pick how to alert you: in the app, by email, or both.");
  return { ok: true, value: { minutes, channels, untilDone: f.get("until_done") === "1", people: f.get("alert_people") === "1" } };
}

function parseTimes(f: Fields, date: string, tz: string): ParseOk<{ startsAt: string; endsAt: string | null; allDay: boolean }> | ParseFail {
  const time = word(f, "time", TIME_LEN);
  const endTime = word(f, "end_time", TIME_LEN);
  const endDate = word(f, "end_date", DATE_LEN) || date;
  if ((time && !TIME.test(time)) || (endTime && !TIME.test(endTime))) return fail("That time doesn't look right.");
  if (!isYmd(endDate) || endDate < date) return fail("It can't end before it starts.");
  if (endTime && !time) return fail("Pick when it starts too.");
  const startsAt = zonedToUtc(date, time || null, tz);
  const ends = endTime || endDate > date ? zonedToUtc(endDate, endTime || time || null, tz) : null;
  if (ends && ends <= startsAt) return fail("It can't end before it starts.");
  return { ok: true, value: { startsAt, endsAt: ends, allDay: !time } };
}

export function parseItemForm(f: Fields, tz: string, rules: DaysheetRules = DAYSHEET_DEFAULTS): ParseOk<ItemValue> | ParseFail {
  const title = word(f, "title", TITLE_MAX);
  if (!title) return fail("Say what it is, for example Farrier visit.");
  const typed = word(f, "date", DATE_LEN);
  if (!isYmd(typed)) return fail("Pick a day.");
  const area = word(f, "area", ID_MAX) || "calendar";
  if (!AREAS.some((a) => a.slug === area)) return fail("Pick an area.");
  const repeat = parseRepeatPlan(f, typed);
  if (!repeat.ok) return repeat;
  // A weekly plan starts on the first of its days, so the first date is always one of them.
  const date = firstOn(typed, repeat.value.byday);
  const times = parseTimes(f, date, tz);
  if (!times.ok) return times;
  if (repeat.value.freq === "hourly" && times.value.allDay) return fail("Something that repeats by the hour needs a start time.");
  const alerts = parseAlerts(f, rules);
  if (!alerts.ok) return alerts;
  const visibility = word(f, "who", WORD_MAX) === "private" ? "private" : "shared";
  const barn = word(f, "barn", ID_MAX);
  const horses = ids(f, "horse", HORSES_MAX);
  const people = visibility === "private" ? [] : ids(f, "person", PEOPLE_MAX);
  // The barn decides who sees it only when no horse does, or when someone on that barn's team gets the job.
  const barnId = visibility === "shared" && isUuid(barn) && (!horses.length || people.length) ? barn : null;
  return { ok: true, value: { title, notes: word(f, "notes", NOTES_MAX) || null, area, ...times.value, date, repeat: repeat.value, visibility, barnId, people, horses, alerts: alerts.value } };
}

/** The whole form as calendar_save takes it: a field left out goes back to empty, so every field is named. */
export const savePayload = (v: ItemValue, tz: string) => ({
  title: v.title, notes: v.notes, area_code: v.area, starts_at: v.startsAt, ends_at: v.endsAt, all_day: v.allDay, tz,
  repeat_freq: v.repeat.freq, repeat_interval: v.repeat.interval, repeat_byday: v.repeat.byday.length ? v.repeat.byday : null, repeat_count: v.repeat.count,
  repeat_until: v.repeat.until, repeat_after_done_days: v.repeat.afterDoneDays, visibility: v.visibility, barn_id: v.barnId, assignees: v.people, horses: v.horses,
});
