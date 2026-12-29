"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { CLIP_TEXT_MAX, parseClipLines } from "../domain/clip-lines";
import { id, LOST, say, type FormResult } from "../domain/form";
import { OFFICE_PAGE } from "../domain/timer-reads";

export async function addClipsAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), pasted = String(f.get("lines") ?? "");
  if (!event) return say(false, LOST);
  if (pasted.length > CLIP_TEXT_MAX) return say(false, "That's too much to add at once. Paste fewer lines.");
  const { rows, bad } = parseClipLines(pasted);
  const unfit = bad.length ? ` These lines didn't fit: ${bad.join(" | ")}` : "";
  if (!rows.length) return say(false, `Nothing was added.${unfit || " Paste a back number and a link on each line."}`);
  const klass = id(f, "class");
  // The database answers with one row, not an id.
  const r = await change<{ added: number; missed: string[] }[]>("run_clips_add", { p_event: event, p_partner: id(f, "partner"), p_rows: rows.map((x) => ({ ...x, class_id: klass })) });
  if (!r.ok) return say(false, r.error);
  revalidatePath(OFFICE_PAGE, "page");
  const added = r.id[0]?.added ?? 0, missed = r.id[0]?.missed ?? [];
  const unmatched = missed.length ? ` These back numbers didn't match: ${missed.join(", ")}. If one rides in more than one class, pick the class.` : "";
  // Not "ok" when something was left over, so the pasted lines stay in the box to fix.
  return say(!unmatched && !unfit, `Videos added: ${added}.${unmatched}${unfit}`);
}
