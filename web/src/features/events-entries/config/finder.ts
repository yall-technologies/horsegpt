// Fixed choices of the event finder. Limits a person might want to change are Admin settings, not here.
export const VIEWS = [
  { key: "list", label: "List" }, { key: "map", label: "Map" }, { key: "month", label: "Calendar" }, { key: "past", label: "Past results" },
] as const;
export type View = (typeof VIEWS)[number]["key"];

export const SORTS = [
  { key: "date", label: "Date" }, { key: "near", label: "Closest" }, { key: "closing", label: "Entries closing first" }, { key: "money", label: "Most added money" }, { key: "new", label: "Newest" },
] as const;
export const WHO = [
  { key: "", label: "All events" }, { key: "here", label: "Enter on HorseGPT" }, { key: "outside", label: "Listed from other sites" }, { key: "saved", label: "Saved by me" }, { key: "mine", label: "Entered or going" },
] as const;

const NEARBY = 25, SHORT_HAUL = 50, HALF_DAY = 100, DAY_HAUL = 250, LONG_HAUL = 500, CROSS_COUNTRY = 1000;
export const RADII_MILES = [NEARBY, SHORT_HAUL, HALF_DAY, DAY_HAUL, LONG_HAUL, CROSS_COUNTRY];
const SMALL_POT = 500, FAIR_POT = 1000, GOOD_POT = 2500, BIG_POT = 5000, HUGE_POT = 10_000;
export const ADDED_MONEY = [SMALL_POT, FAIR_POT, GOOD_POT, BIG_POT, HUGE_POT];
export const STARS_MOST = 5;
export const WORDS_MAX = 80;
export const YEAR_DIGITS = 4;
export const MONTH_CHIPS = 6;
export const WEEK_DAYS = 7;
export const FRIDAY = 5;
export const ROW_SIZE = 6;
/** The map asks for every fitting event at once, up to what one request may return. */
export const MAP_MAX = 1000;
export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
export const MINUTE_MS = 60_000;
export const SECOND_MS = 1000;
