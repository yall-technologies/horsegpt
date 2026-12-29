// Sizes that match the database's own column checks and the shape of the screens. Every rule of the game is an Admin setting instead (settings-racing.ts).
export const RUNNERS_MAX = 30;
export const RACE_NO_MAX = 30;
export const TRACK_MIN = 2;
export const TRACK_MAX = 80;
export const TYPE_MAX = 60;
export const DISTANCE_MAX = 30;
export const HORSE_MAX = 120;
export const PERSON_MAX = 80;
export const NOTE_MAX = 280;
export const LINK_MAX = 500;
export const CSV_MAX = 20_000;
export const CSV_FILE_MAX = 200_000;
export const NAME_MAX = 80;
export const ABOUT_MAX = 500;
export const LIVES_MAX = 10;
export const PROBLEMS_SHOWN = 3;
/** Rows one page reads. */
export const RACES_READ = 200;
export const FIELD_READ = 3000;
/** One page of a list that is read to its end. Well under the most rows the database gives in one answer. */
export const PAGE_READ = 500;
export const PAST_READ = 100;
/** Days a list looks back. */
export const LIST_DAYS = 60;
/** Lines shown before "show all". */
export const TOP_SHOWN = 5;
export const SOON_SHOWN = 6;
export const PAST_SHOWN = 30;
export const PERCENT = 100;
export const PODIUM = 3;
/** Hours ahead the home list calls "closing soon". */
export const SOON_HOURS = 6;
export const HOUR_MS = 3_600_000;
/** Horses shown before "show all"; a longer list also gets a find box in the pick form. */
export const FIELD_SHOWN = 30;
/** Members' picks shown before "show all". */
export const PICKS_SHOWN = 20;
/** How often the countdown looks at the clock. */
export const TICK_MS = 60_000;
/** A race in a calendar file: how long it takes there, and how long before it the reminder rings. */
export const ICS_RACE_MIN = 15;
export const ICS_ALARM_MIN = 15;
/** How far ahead, and how much, one AI lookup reads. */
export const AI_DAYS = 7;
export const AI_RACES = 30;
export const AI_FORM = 5;
