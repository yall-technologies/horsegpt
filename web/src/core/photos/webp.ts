import { ascii, join, startsWith, view } from "./bytes.ts";
import { EXIF_HEAD, RIFF, TIFF } from "./formats.ts";
import { orientationOf, orientationOnly } from "./tiff.ts";

export const isWebp = (b: Uint8Array) => startsWith(b, "RIFF") && startsWith(b, "WEBP", RIFF.brandAt);

function chunk(name: string, body: Uint8Array): Uint8Array {
  const head = join([ascii(name), new Uint8Array(RIFF.sizeAt)]);
  view(head).setUint32(RIFF.sizeAt, body.length, true);
  return join([head, body, new Uint8Array(body.length % 2)]);
}

/** Drops the photo's details, and keeps only which way up it goes. */
export function stripWebp(b: Uint8Array): { bytes: Uint8Array<ArrayBuffer>; stripped: boolean } {
  const parts: Uint8Array[] = [];
  let orientation: number = TIFF.upright;
  let stripped = false;
  let at: number = RIFF.fileHead;
  while (at + RIFF.chunkHead <= b.length) {
    const size = view(b).getUint32(at + RIFF.sizeAt, true);
    const next = Math.min(at + RIFF.chunkHead + size + (size % 2), b.length);
    const body = b.subarray(at + RIFF.chunkHead, Math.min(at + RIFF.chunkHead + size, b.length));
    if (startsWith(b, "EXIF", at)) {
      stripped = true;
      orientation = orientationOf(startsWith(body, EXIF_HEAD) ? body.subarray(EXIF_HEAD.length) : body);
    } else if (startsWith(b, "XMP ", at)) stripped = true;
    else parts.push(b.slice(at, next));
    at = next;
  }
  if (!stripped) return { bytes: Uint8Array.from(b), stripped };
  const turned = orientation !== TIFF.upright;
  if (turned) parts.push(chunk("EXIF", orientationOnly(orientation)));
  const features = parts.find((p) => startsWith(p, "VP8X"));
  if (features) features[RIFF.chunkHead] = ((features[RIFF.chunkHead] ?? 0) & ~(RIFF.exifFlag | RIFF.xmpFlag)) | (turned ? RIFF.exifFlag : 0);
  const bytes = join([b.subarray(0, RIFF.fileHead), ...parts]);
  view(bytes).setUint32(RIFF.sizeAt, bytes.length - RIFF.chunkHead, true);
  return { bytes, stripped };
}
