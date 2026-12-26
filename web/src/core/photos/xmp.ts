import { find } from "./bytes.ts";
import { PRINTABLE_SPACE } from "./formats.ts";

const OPEN = "<x:xmpmeta";
const CLOSE = "</x:xmpmeta>";
const PLACE = "(?:GPS\\w+|City|State|ProvinceState|CountryName|CountryCode|Country|Sublocation|Location)";
const VALUES = [new RegExp(`(\\w+:${PLACE}\\s*=\\s*["'])([^"']*)`, "g"), new RegExp(`(<\\w+:${PLACE}(?:\\s[^>]*)?>)([^<]*)`, "g")];

/** Blanks place details in the photo's text notes, in place. */
export function blankPlaceNotes(b: Uint8Array): boolean {
  let wiped = false;
  for (let at = find(b, OPEN); at !== -1; at = find(b, OPEN, at + 1)) {
    const end = find(b, CLOSE, at);
    if (end === -1) break;
    const text = new TextDecoder("latin1").decode(b.subarray(at, end));
    for (const pattern of VALUES) {
      for (const m of text.matchAll(pattern)) {
        const from = at + m.index + (m[1] ?? "").length;
        const size = (m[2] ?? "").length;
        if (!size) continue;
        b.fill(PRINTABLE_SPACE, from, from + size);
        wiped = true;
      }
    }
  }
  return wiped;
}
