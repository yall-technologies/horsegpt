import { ascii, find, startsWith, view } from "./bytes.ts";
import { BOX, HEIC_BRANDS } from "./formats.ts";

// A video is a row of boxes, each with its length and a four-letter name. These can come first in one.
const FIRST_BOXES = ["ftyp", "moov", "mdat", "wide", "free", "skip", "pnot"];
const PLACE_KEYS = ["\xa9xyz", "com.apple.quicktime.location"];
// Written as latitude then longitude: +32.7592-097.7972+280.0/ or, in whole degrees, +32-097/.
const PLACE = /[+-]\d{2,}\.\d+[+-]\d{3,}\.\d+(?:[+-]\d+(?:\.\d+)?)?|[+-]\d{2,}[+-]\d{3,}(?:[+-]\d+(?:\.\d+)?)?\//g;
const ZERO = "0".charCodeAt(0);
const NINE = "9".charCodeAt(0);

/** Photos and videos from newer phones share this container (HEIC, AVIF, MOV, MP4, 3GP). Older MOV files have no "ftyp". */
export const isContainer = (b: Uint8Array) => FIRST_BOXES.some((name) => startsWith(b, name, BOX.nameAt));

/** A container that holds a video, not a still photo. */
export const isVideo = (b: Uint8Array) => isContainer(b)
  && !(startsWith(b, "ftyp", BOX.nameAt) && HEIC_BRANDS.some((brand) => startsWith(b, brand, BOX.brandAt)));

function blankWrittenPlaces(b: Uint8Array): boolean {
  if (PLACE_KEYS.every((key) => find(b, key) === -1)) return false;
  let wiped = false;
  for (const m of new TextDecoder("latin1").decode(b).matchAll(PLACE)) {
    for (let at = m.index; at < m.index + m[0].length; at++) {
      const c = b[at] ?? 0;
      if (c >= ZERO && c <= NINE) b[at] = ZERO;
    }
    wiped = true;
  }
  return wiped;
}

/** Android's 3GP videos keep the place in a box of its own. The box is renamed to empty space and cleared. */
function blankLociBoxes(b: Uint8Array): boolean {
  let wiped = false;
  for (let name = find(b, "loci"); name !== -1; name = find(b, "loci", name + 1)) {
    const start = name - BOX.nameAt;
    const size = start < 0 ? 0 : view(b).getUint32(start);
    if (size < BOX.lociBytes || start + size > b.length) continue;
    b.fill(0, name, start + size);
    b.set(ascii("free"), name);
    wiped = true;
  }
  return wiped;
}

/** Turns the place recorded in one box of a video into zeros. Nothing in the file moves. */
export function blankPlaceInBox(b: Uint8Array): boolean {
  const written = blankWrittenPlaces(b);
  return blankLociBoxes(b) || written;
}

/** Does it for every video held in the bytes, also one tucked behind a photo. */
export function blankVideoPlace(b: Uint8Array): boolean {
  let wiped = false;
  for (let name = find(b, "moov"); name !== -1; name = find(b, "moov", name + 1)) {
    const start = name - BOX.nameAt;
    const size = start < 0 ? 0 : view(b).getUint32(start);
    const end = size >= BOX.headBytes ? Math.min(start + size, b.length) : b.length;
    if (blankPlaceInBox(b.subarray(name, end))) wiped = true;
  }
  return wiped;
}
