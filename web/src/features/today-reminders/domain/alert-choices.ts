// Which alert times the forms offer, and the plain words for one. Minutes count back from the start, or from the morning hour on a day with no time.
const HOUR = 60;
const DAY = 1440;
const WEEK = 10080;
const QUARTER = 15;
const HALF = 30;
const TWO_WEEKS = 20160;
const THIRTY_DAYS = 43200;

const TIMED = [0, QUARTER, HALF, HOUR, 2 * HOUR, DAY, 2 * DAY, WEEK, TWO_WEEKS, THIRTY_DAYS];
const ALL_DAY = [0, DAY, 2 * DAY, WEEK, TWO_WEEKS, THIRTY_DAYS];

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

export function alertWords(minutes: number, allDay: boolean): string {
  if (minutes === 0) return allDay ? "That morning" : "At the time";
  if (minutes === DAY) return "The day before";
  if (minutes === WEEK) return "A week before";
  if (minutes % WEEK === 0) return `${plural(minutes / WEEK, "week")} before`;
  if (minutes % DAY === 0) return `${plural(minutes / DAY, "day")} before`;
  if (minutes % HOUR === 0) return `${plural(minutes / HOUR, "hour")} before`;
  return `${plural(minutes, "minute")} before`;
}

/** The choices, with any time already set on the item kept in the list. */
export function alertChoices(allDay: boolean, set: number[] = []): { minutes: number; words: string }[] {
  const all = [...new Set([...(allDay ? ALL_DAY : TIMED), ...set])].sort((a, b) => a - b);
  return all.map((minutes) => ({ minutes, words: alertWords(minutes, allDay) }));
}

/** "in 15 minutes", "in 3 hours": how long a snoozed alert waits. */
export const waitWords = (minutes: number) => (minutes % HOUR === 0 ? plural(minutes / HOUR, "hour") : plural(minutes, "minute"));
