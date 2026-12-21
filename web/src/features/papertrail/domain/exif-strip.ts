import { JPEG } from "../config/limits.ts";

/** Drop JPEG APP1 (EXIF/GPS) segments. Other formats pass through unchanged. */
export function stripExifGps(bytes: Uint8Array): { bytes: Uint8Array; stripped: boolean } {
  if (bytes.length < JPEG.minBytes || bytes[0] !== JPEG.marker || bytes[1] !== JPEG.soi) {
    return { bytes, stripped: false };
  }
  const out: number[] = [JPEG.marker, JPEG.soi];
  let i = 2;
  let stripped = false;
  while (i + JPEG.lookAhead < bytes.length) {
    if (bytes[i] !== JPEG.marker) {
      out.push(...bytes.slice(i));
      break;
    }
    const marker = bytes[i + 1] ?? 0;
    if (marker === JPEG.soi) {
      i += 2;
      continue;
    }
    const size = ((bytes[i + 2] ?? 0) << JPEG.byteShift) + (bytes[i + JPEG.lookAhead] ?? 0);
    const next = i + 2 + size;
    if (marker === JPEG.app1) {
      stripped = true;
      i = next;
      continue;
    }
    out.push(...bytes.slice(i, next));
    i = next;
    if (marker === JPEG.sos) {
      out.push(...bytes.slice(i));
      break;
    }
  }
  return { bytes: Uint8Array.from(out), stripped };
}

export function webpThumbPath(sourcePath: string): string {
  return sourcePath.replace(/\.[^.]+$/, "") + ".thumb.webp";
}
