import { startsWith, view } from "./bytes.ts";
import { BOX } from "./formats.ts";
import { blankPlaceInBox } from "./video.ts";
import { blankPlaceNotes } from "./xmp.ts";

// The boxes that can say where a video was made. The pictures and sound are never read.
const DETAIL_BOXES = ["moov", "meta", "udta", "uuid"];
const WIDE_SIZE = 1;

const read = async (file: Blob, from: number, to: number) => new Uint8Array(await file.slice(from, to).arrayBuffer());

function boxBytes(head: Uint8Array, left: number): number {
  const short = view(head).getUint32(0);
  if (short === WIDE_SIZE && head.length >= BOX.wideHeadBytes) return Number(view(head).getBigUint64(BOX.headBytes));
  return short === 0 ? left : short; // 0 means: to the end of the file
}

/** The video in pieces with its place gone, or null when it holds none. Reads only the detail boxes, so a long video fits a phone's memory. */
export async function videoWithoutPlace(file: Blob): Promise<BlobPart[] | null> {
  const parts: BlobPart[] = [];
  let kept = 0;
  for (let at = 0; at + BOX.headBytes <= file.size;) {
    const head = await read(file, at, at + BOX.wideHeadBytes);
    const size = boxBytes(head, file.size - at);
    if (size < BOX.headBytes) break; // damaged: the rest goes as it is
    const next = Math.min(at + size, file.size);
    if (DETAIL_BOXES.some((name) => startsWith(head, name, BOX.nameAt))) {
      const box = await read(file, at, next);
      if ([blankPlaceInBox(box), blankPlaceNotes(box)].some(Boolean)) {
        parts.push(file.slice(kept, at), box);
        kept = next;
      }
    }
    at = next;
  }
  return parts.length ? [...parts, file.slice(kept)] : null;
}
