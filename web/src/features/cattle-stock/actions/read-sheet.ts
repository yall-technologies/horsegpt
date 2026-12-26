"use server";
import { readLiveFlag } from "@core/policy/live-flag";
import { change } from "../data/call";
import { PHOTO_MAX_BYTES, type SheetRecord } from "../domain/sheet";
import { readTallySheet } from "../services/read-sheet";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
const NOT_READ = "The sheet couldn't be read. Type or paste the list instead.";

export async function readSheetAction(form: FormData): Promise<{ rows: SheetRecord[] } | { error: string }> {
  if (!(await readLiveFlag("stock_sheet_reader"))) return { error: NOT_READ };
  const photo = form.get("photo");
  if (!(photo instanceof File) || !TYPES.has(photo.type)) return { error: "Pick a JPEG, PNG, WebP or HEIC photo." };
  if (!photo.size || photo.size > PHOTO_MAX_BYTES) return { error: "That photo is too big. Take it again at a smaller size, or type or paste the list." };
  const take = await change("stock_sheet_read_take", {});
  if (!take.ok) return { error: take.error };
  const rows = await readTallySheet(photo.type, new Uint8Array(await photo.arrayBuffer()));
  return rows?.length ? { rows } : { error: NOT_READ };
}
