// Today and reminders (DaySheet): public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (pages, calendar loaders, cron) are in server.ts.
export { manifest } from "./manifest";
export {
  DAYSHEET_DEFAULTS, DAYSHEET_BOUNDS, DAYSHEET_SETTING_KEYS, mergeDaysheetRules, reminderLeadMinutes, type DaysheetRules,
} from "./config/daysheet-defaults";
export {
  SOURCES, CATEGORY_WORDS, INTERVALS, BUCKET_WORDS, intervalsOf, bucketOf, categoryOf, rollNext, workedOutDue, fromCalendar,
  groupDue, buildDueList, snoozeTo, filterDue,
  type Source, type Category, type IntervalRule, type Bucket, type LastRecord, type DueItem, type CalendarLike,
} from "./domain/due-rules";
export {
  parseDismiss, parseSetReminder, parseMarkDone, parseSnooze, parseOwnReminder, isUuid, clip,
} from "./domain/reminder-parse";
export { splitTodayItems, type TodayLike } from "./domain/today-split";
export {
  parseCalendarView, parseCalendarDay, parseHorseFilter, calendarRange, calendarStep, calendarQuery,
  type CalendarView, type CalendarSearch,
} from "./domain/calendar-params";
export type { CalendarItem, Occurrence, CalendarFilter, NewCalendarItem } from "./data/calendar-types";
export { DueSoon, type DueRow } from "./components/due-soon";
export { ReminderRow } from "./components/reminder-row";
export { SetReminderForm, OwnReminderForm } from "./components/reminders-ui";
export { AddItem } from "./components/add-item";
export { DoneButton } from "./components/item-buttons";
export { UndoBar } from "./components/undo-bar";
export { itemHref } from "./domain/item-href";
export { DueList, HorseStatus, whoFor, type HorseNames } from "./components/due-list";
export { dismissAction, type Result } from "./actions/dismiss-reminder";
export { setReminderAction } from "./actions/set-reminder";
export { markDoneAction } from "./actions/mark-done";
export { snoozeAction } from "./actions/snooze-due";
export { addOwnReminderAction } from "./actions/add-own-reminder";
export { tickRoundAction } from "./actions/tick-round";
export { fedAllAction } from "./actions/fed-all";
