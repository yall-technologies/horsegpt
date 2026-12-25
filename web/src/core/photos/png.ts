import { join, startsWith, view } from "./bytes.ts";
import { PNG } from "./formats.ts";

const NOTES = ["iTXt", "tEXt", "zTXt"];
export const isPng = (b: Uint8Array) => startsWith(b, "\x89PNG\r\n\x1a\n");

const holdsDetails = (b: Uint8Array, at: number) => startsWith(b, "eXIf", at + PNG.typeAt)
  || (NOTES.some((name) => startsWith(b, name, at + PNG.typeAt))
    && (startsWith(b, "XML:com.adobe.xmp", at + PNG.dataAt) || startsWith(b, "Raw profile type", at + PNG.dataAt)));

/** Drops the picture's details. Its other notes, such as a title, stay. */
export function stripPng(b: Uint8Array): { bytes: Uint8Array<ArrayBuffer>; stripped: boolean } {
  const parts: Uint8Array[] = [b.subarray(0, PNG.headBytes)];
  let stripped = false;
  let at: number = PNG.headBytes;
  while (at + PNG.frameBytes <= b.length) {
    const next = Math.min(at + PNG.frameBytes + view(b).getUint32(at), b.length);
    if (holdsDetails(b, at)) stripped = true;
    else parts.push(b.subarray(at, next));
    at = next;
  }
  parts.push(b.subarray(at));
  return { bytes: join(parts), stripped };
}
