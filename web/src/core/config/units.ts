// Fixed units of measure shared by every app. They never change, so they live in code, not in admin settings.
export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60_000;
export const MS_PER_DAY = 86_400_000;
export const MINUTES_PER_DAY = 1440;
/** Decimal sizes, the way phones and computers show a file's size. */
export const BYTES_PER_KB = 1000;
export const BYTES_PER_MB = 1_000_000;
/** Binary size, used for upload caps. */
export const BYTES_PER_MIB = 1_048_576;
export const HEX_RADIX = 16;
/** "2026" */
export const YEAR_CHARS = 4;
/** "2026-12-19" */
export const ISO_DATE_CHARS = 10;
/** "Dec" */
export const MONTH_ABBR_CHARS = 3;
export const MAX_LATITUDE = 90;
export const MAX_LONGITUDE = 180;
export const DEGREES_PER_HALF_TURN = 180;
