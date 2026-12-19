// Format ceilings and units for Corral's forms and reads. These are security and format rules (the longest text a
// field takes, how a date string is cut), so they stay in code. Business limits are NOT here: they are settings rows
// (social_* in system_settings), changed on the admin panel and logged.

// Longest text a form field keeps, by kind of field.
export const CAP_DIGITS = 8;
export const CAP_SHORT_CODE = 10;
export const CAP_MONEY = 12;
export const CAP_AMOUNT_TEXT = 20;
export const CAP_ID = 40;
export const CAP_COLOR = 40;
export const CAP_WORD = 60;
export const CAP_REF = 80;
export const CAP_PARTY = 90;
export const CAP_NAME = 120;
export const CAP_LINE = 200;
export const CAP_NOTE = 300;
export const CAP_LONG = 1000;
export const CAP_MESSAGE = 1500;
export const CAP_ABOUT = 2000;
export const CAP_STORY = 3000;
export const CAP_STORY_LONG = 4000;
export const CAP_LINKS_JSON = 6000;
export const CAP_FILE_NAME = 80;
export const CAP_SLUG = 60;
export const CAP_GROUP_SLUG = 48;
export const MIN_SLUG = 3;
export const MIN_TITLE = 3;
export const CAP_LIST_ITEMS = 12;
export const CAP_LOOKING_FOR = 3;
export const CAP_IDS = 50;
export const CAP_ROWS = 300;
export const CAP_PICK_ROWS = 50;
export const CAP_EVENT_PICK = 60;
export const CAP_PENDING_OFFERS = 5;
export const CAP_HANDLES = 300;
export const SEARCH_WAIT_MS = 250;

// Units.
export const ISO_DAY = 10; // "YYYY-MM-DD".length
export const MINUTE_S = 60;
export const HOUR_S = 3600;
export const DAY_S = 86_400;
export const WEEK_DAYS = 7;
export const DAY_MS = 86_400_000;
export const MB = 1_048_576;
export const METERS_PER_MILE = 1609.344;
export const MINUTES_PER_HOUR = 60;
export const SIGNED_URL_SECONDS = 3600;
export const CENTS = 100;
export const KB = 1024;
export const MS_PER_S = 1000;
export const DAYS_PER_WEEK = 7;
export const TENTHS = 10;
export const PAGE_TITLE_MIN = 3;
export const SLUG_TRIES = 4;
export const RANDOM_SLUG_BYTES = 3;
export const AGE_MAX_YEARS = 45;
export const FOAL_YEAR_MIN = 1950;
export const HANDS_MIN = 6;
export const HANDS_MAX = 20;
export const SCORE_MAX = 1000;
export const URL_MAX = 300;
export const TEAM_PREFIX = "team:".length;
export const COUNT_WARN_AT = 300; // characters left before the post box shows the count
export const MEDIA_GRID = 4; // photos shown in a post before "+n more"
export const BAR_TONES = 5;
export const ORDINAL_TEENS = 20;
export const ORDINAL_BASE = 10;
export const FANTASY_TOP_PLACES = 10;
export const PROOF_MB = 15;
export const DIRECT_UPLOAD_MB = 4;
export const COMMUNITY_FILES = 6;
export const BYTES_PER_MB_DISPLAY = 1_000_000;
export const ACCESS_COOLDOWN_DAYS = 7;
export const ANSWER_WITHIN_DAYS = 3;
export const ENDS_SOON_DAYS = 30;
const GIFT_10 = 1000;
const GIFT_25 = 2500;
const GIFT_50 = 5000;
const GIFT_100 = 10_000;
export const GIFT_AMOUNTS_CENTS = [GIFT_10, GIFT_25, GIFT_50, GIFT_100] as const;
export const CAP_POST_FILES = 10; // database ceiling (posts_media_check); the live limit is the social_post_max_files setting
// Link reader format ceilings (link_cards columns and how much of a page is read for its preview tags).
export const CAP_URL = 2048;
export const CAP_CARD_TITLE = 300;
export const CAP_CARD_TEXT = 600;
export const CAP_CARD_SITE = 120;
export const CAP_LINK_HTML_BYTES = 262_144;
export const CAP_LINK_HOPS = 3;
export const HTTP_REDIRECT_FIRST = 300; // 3xx answers are redirects
export const SEARCH_OUTER = 50; // database ceiling for one search; the live count is the social_search_results setting
export const TYPE_PAUSE_MS = 250; // search-as-you-type waits this long after the last key
export const PREVIEW_CHARS = 140; // text shown on a "Posting…" card
export const CIRCLE_PREVIEW = 12; // people shown per circle on Find people
// Random tail on a community slug so two with the same name never clash.
export const SLUG_TAIL = 4;
// Middle of the lower 48 states, [longitude, latitude]: where a map with no pins starts.
const US_LNG = -98.35;
const US_LAT = 39.5;
export const US_CENTER: [number, number] = [US_LNG, US_LAT];
