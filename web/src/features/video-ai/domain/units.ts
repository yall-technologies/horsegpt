// Numbers with one meaning everywhere in this app: time, picture shape, file sizes and the lengths of what a form sends.
export const MS_PER_SECOND = 1000;
export const SECONDS_PER_MINUTE = 60;
export const DAY_MS = 86_400_000;
export const HOURS_4_MS = 14_400_000;
/** Times are shown to a thousandth of a second. */
export const TIME_DECIMALS = 3;

const WIDE_W = 16, WIDE_H = 9;
/** The shape a phone films in, used until a video says its own. */
export const WIDE = WIDE_W / WIDE_H;

export const BYTES_PER_KB = 1024;
export const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;
/** Every JPEG file starts with these two bytes. */
export const JPEG_START = { first: 0xff, second: 0xd8 };
/** A picture sent as text is about this much longer than the picture itself. */
export const BASE64_ROOM = 1.4;

/** The longest id, chip number or similar a form may send. */
export const ID_MAX = 40;
/** A microchip number, in digits: a part of one is enough to look for. */
export const CHIP = { min: 4, max: 23 };
