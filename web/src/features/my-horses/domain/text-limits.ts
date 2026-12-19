// Format guards on typed text and addresses: they match the database's own column checks and keep junk out. They are
// security and format rules, so they stay in code (Kinnon's rule); business limits live in the database instead.
export const TINY_TEXT = 10;
export const ROLE_TEXT = 20;
export const SHORT_TEXT = 40;
export const BREED_TEXT = 60;
export const REF_TEXT = 80;
export const NAME_TEXT = 120;
export const LINK_TEXT = 200;
export const EMAIL_TEXT = 254;
export const NOTE_TEXT = 300;
export const LONG_TEXT = 1000;
export const JOURNAL_TEXT = 4000;
export const STORAGE_PATH_TEXT = 300;
export const ISO_DATE_CHARS = 10;
export const ID_SUFFIX_CHARS = 8;
export const APPEAL_MIN_CHARS = 10;
// Years a horse can be foaled in (a format check on a typed 4-digit year).
export const FOAL_YEAR_MIN = 1950;
export const FOAL_YEAR_MAX = 2100;
// Ownership shares are kept to three decimals.
export const SHARE_ROUNDING = 1000;
export const HEX_RADIX = 16;
export const BYTES_PER_KB = 1024;
export const YEAR_CHARS = 4;
