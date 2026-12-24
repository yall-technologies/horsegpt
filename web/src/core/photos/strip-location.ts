import { isJpeg, stripJpeg } from "./jpeg.ts";
import { isPng, stripPng } from "./png.ts";
import { blankEveryGps } from "./tiff.ts";
import { blankVideoPlace, isContainer } from "./video.ts";
import { isWebp, stripWebp } from "./webp.ts";
import { blankPlaceNotes } from "./xmp.ts";

export type Stripped = { bytes: Uint8Array<ArrayBuffer>; stripped: boolean };

/** Takes the place a photo or video was made out of the file. The picture itself isn't changed. Other files come back as they are. */
export function stripLocation(source: Uint8Array): Stripped {
  const inPlace = isContainer(source);
  if (!inPlace && !isJpeg(source) && !isWebp(source) && !isPng(source)) return { bytes: Uint8Array.from(source), stripped: false };
  const out = isJpeg(source) ? stripJpeg(source) : isWebp(source) ? stripWebp(source) : isPng(source) ? stripPng(source)
    : { bytes: Uint8Array.from(source), stripped: false };
  // A phone can tuck a second picture behind the first, so the whole file is looked at, not only its first details block.
  const wiped = [blankEveryGps(out.bytes), blankPlaceNotes(out.bytes), inPlace && blankVideoPlace(out.bytes)];
  return { bytes: out.bytes, stripped: out.stripped || wiped.some(Boolean) };
}

/** The same for a picked file, on the phone, before it goes straight to storage. */
export async function withoutLocation(file: File): Promise<File> {
  const { bytes, stripped } = stripLocation(new Uint8Array(await file.arrayBuffer()));
  return stripped ? new File([bytes], file.name, { type: file.type, lastModified: file.lastModified }) : file;
}
