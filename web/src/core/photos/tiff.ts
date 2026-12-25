import { ascii, find, join, startsWith, view } from "./bytes.ts";
import { TIFF, TIFF_TYPE_BYTES } from "./formats.ts";

type Entry = { at: number; type: number; count: number };
type List = { at: number; entries: Entry[]; little: boolean };

/** One list of photo details, or null when the block is damaged. */
function readList(b: Uint8Array, at: number, little: boolean): List | null {
  if (at < TIFF.headBytes || at + TIFF.countBytes > b.length) return null;
  const v = view(b);
  const total = v.getUint16(at, little);
  if (at + TIFF.countBytes + total * TIFF.entryBytes > b.length) return null;
  const entries = Array.from({ length: total }, (_, i) => {
    const entry = at + TIFF.countBytes + i * TIFF.entryBytes;
    return { at: entry, type: v.getUint16(entry + TIFF.typeAt, little), count: v.getUint32(entry + TIFF.countAt, little) };
  });
  return { at, entries, little };
}

function firstList(b: Uint8Array): List | null {
  const little = startsWith(b, TIFF.littleEndian);
  if ((!little && !startsWith(b, TIFF.bigEndian)) || b.length < TIFF.headBytes) return null;
  return readList(b, view(b).getUint32(TIFF.firstListAt, little), little);
}

const entryFor = (b: Uint8Array, list: List, tag: number) => list.entries.find((e) => view(b).getUint16(e.at, list.little) === tag);

/** Which way up the photo is shown (1 to 8). 1 when the block doesn't say. */
export function orientationOf(b: Uint8Array): number {
  const list = firstList(b);
  const entry = list && entryFor(b, list, TIFF.orientation);
  const value = entry ? view(b).getUint16(entry.at + TIFF.valueAt, list.little) : TIFF.upright;
  return value >= TIFF.upright && value <= TIFF.sideways ? value : TIFF.upright;
}

/** A details block that holds nothing but which way up the photo goes. */
export function orientationOnly(orientation: number): Uint8Array {
  const b = join([ascii(TIFF.bigEndian), new Uint8Array(TIFF.headBytes + TIFF.countBytes + TIFF.entryBytes)]);
  const v = view(b);
  const entry = TIFF.headBytes + TIFF.countBytes;
  v.setUint32(TIFF.firstListAt, TIFF.headBytes);
  v.setUint16(TIFF.headBytes, 1);
  v.setUint16(entry, TIFF.orientation);
  v.setUint16(entry + TIFF.typeAt, TIFF.shortType);
  v.setUint32(entry + TIFF.countAt, 1);
  v.setUint16(entry + TIFF.valueAt, orientation);
  return b;
}

/** Wipes the location list in place, so nothing else in the file moves. */
function blankGps(b: Uint8Array): boolean {
  const list = firstList(b);
  const pointer = list && entryFor(b, list, TIFF.gps);
  if (!pointer) return false;
  const gps = readList(b, view(b).getUint32(pointer.at + TIFF.valueAt, list.little), list.little);
  if (!gps || gps.entries.length === 0) return false;
  for (const e of gps.entries) {
    const bytes = (TIFF_TYPE_BYTES[e.type] ?? 1) * e.count;
    if (bytes <= TIFF.inlineBytes) continue;
    const at = view(b).getUint32(e.at + TIFF.valueAt, gps.little);
    b.fill(0, at, at + bytes);
  }
  b.fill(0, gps.at, gps.at + TIFF.countBytes + gps.entries.length * TIFF.entryBytes);
  return true;
}

/** Wipes the location from every details block in the file, wherever the format keeps it and whatever stands in front of it. */
export function blankEveryGps(b: Uint8Array): boolean {
  let wiped = false;
  for (const start of [TIFF.bigEndian, TIFF.littleEndian]) {
    for (let at = find(b, start); at !== -1; at = find(b, start, at + 1)) if (blankGps(b.subarray(at))) wiped = true;
  }
  return wiped;
}
