import { find, startsWith } from "./bytes.ts";

const BRAND_AT = 4;
const PLACE_KEYS = ["\xa9xyz", "com.apple.quicktime.location.ISO6709"];
const PLACE = /[+-]\d{2,}\.\d+[+-]\d{3,}\.\d+(?:[+-]\d+\.\d+)?/g;
const ZERO = "0".charCodeAt(0);
const NINE = "9".charCodeAt(0);

/** Photos and videos from newer phones share this container (HEIC, AVIF, MOV, MP4). */
export const isContainer = (b: Uint8Array) => startsWith(b, "ftyp", BRAND_AT);

/** Turns a video's recorded place into zeros, in place. Only looks when the file says it holds one. */
export function blankVideoPlace(b: Uint8Array): boolean {
  const index = find(b, "moov");
  if (index === -1 || PLACE_KEYS.every((key) => find(b, key, index) === -1)) return false;
  let wiped = false;
  for (const m of new TextDecoder("latin1").decode(b.subarray(index)).matchAll(PLACE)) {
    for (let at = index + m.index; at < index + m.index + m[0].length; at++) {
      const c = b[at] ?? 0;
      if (c >= ZERO && c <= NINE) b[at] = ZERO;
    }
    wiped = true;
  }
  return wiped;
}
