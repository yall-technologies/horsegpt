"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { isState } from "@core/config/states";
import { isYmd, todayIn } from "@/lib/care-dates";
import { id, ids, say, text, whole, type FormResult } from "@features/cattle-stock";
import { change } from "@features/cattle-stock/server";
import { addRecordFiles } from "@features/uploads-documents/server";
import { FIELD, PAPER, WIDE } from "../config/limits";

const files = (f: FormData) => f.getAll("file_path").map(String).slice(0, PAPER.most)
  .map((path, i) => ({ path, name: String(f.getAll("file_name")[i] ?? "Paper"), mime: String(f.getAll("file_mime")[i] ?? "") || "application/octet-stream", size: Number(f.getAll("file_size")[i]) || 0 }));

/** Writes down an inspection, with the stock and horses on it and its papers, which the phone has already put in private storage. */
export async function saveInspectionAction(_: FormResult, f: FormData): Promise<FormResult> {
  const day = text(f, "inspected_on"), until = text(f, "good_until"), state = text(f, "state", FIELD.state), head = whole(f, "head", 1, WIDE.head);
  if (!isYmd(day) || day > todayIn(await getTz())) return say(false, "Pick the day it was inspected, today or before.");
  if (until && (!isYmd(until) || until < day)) return say(false, "The day it is good until can't be before the inspection.");
  if (state && !isState(state)) return say(false, "Pick the state from the list.");
  if (Number.isNaN(head)) return say(false, "Head is a whole number.");
  const r = await change<string>("brand_inspection_save", {
    p_id: id(f, "id"), p_stock: ids(f, "stock"), p_horses: ids(f, "horses"),
    p: {
      brand_id: id(f, "brand"), inspected_on: day, reason: text(f, "reason_typed", FIELD.word) || text(f, "reason", FIELD.word), inspector: text(f, "inspector", FIELD.line), certificate: text(f, "certificate", FIELD.word), state,
      going_to: text(f, "going_to", FIELD.place), good_until: until || null, head, notes: text(f, "notes", FIELD.note),
    },
  });
  if (!r.ok) return say(false, r.error);
  const kept = await addRecordFiles("other", r.id, files(f));
  revalidatePath("/brands", "layout");
  return say(true, kept ? "Inspection saved." : "The inspection is saved, but its papers didn't attach. Change it and add them again.");
}
