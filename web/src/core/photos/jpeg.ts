import { ascii, join, startsWith, view } from "./bytes.ts";
import { EXIF_HEAD, JPEG, TIFF } from "./formats.ts";
import { orientationOf, orientationOnly } from "./tiff.ts";

export const isJpeg = (b: Uint8Array) => b.length >= JPEG.minBytes && b[0] === JPEG.mark && b[1] === JPEG.start;

function orientationPart(orientation: number): Uint8Array {
  const body = join([ascii(EXIF_HEAD), orientationOnly(orientation)]);
  const head = Uint8Array.of(JPEG.mark, JPEG.app1, 0, 0);
  view(head).setUint16(2, body.length + 2);
  return join([head, body]);
}

/** Drops the photo's details, and keeps only which way up it goes. */
export function stripJpeg(b: Uint8Array): { bytes: Uint8Array<ArrayBuffer>; stripped: boolean } {
  const parts: Uint8Array[] = [];
  let orientation: number = TIFF.upright;
  let stripped = false;
  let at = 2;
  while (at + JPEG.headBytes <= b.length && b[at] === JPEG.mark && b[at + 1] !== JPEG.scan) {
    const next = at + 2 + view(b).getUint16(at + 2);
    if (b[at + 1] === JPEG.app1) {
      stripped = true;
      if (startsWith(b, EXIF_HEAD, at + JPEG.headBytes)) orientation = orientationOf(b.subarray(at + JPEG.headBytes + EXIF_HEAD.length, next));
    } else if (b[at + 1] === JPEG.app13) stripped = true; // older photo programs write the town here
    else parts.push(b.subarray(at, next));
    at = next;
  }
  parts.push(b.subarray(Math.min(at, b.length)));
  const kept = orientation === TIFF.upright ? [] : [orientationPart(orientation)];
  return { bytes: join([b.subarray(0, 2), ...kept, ...parts]), stripped };
}
