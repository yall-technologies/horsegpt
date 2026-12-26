import { YEAR_CHARS } from "../../../core/config/units.ts";

/** The year a day written like 2026-03-01 falls in. */
export const yearOf = (day: string) => Number(day.slice(0, YEAR_CHARS));
