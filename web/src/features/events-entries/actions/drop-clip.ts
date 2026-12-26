"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, type FormResult } from "../domain/form";
import { OFFICE_PAGE } from "../domain/timer-reads";

export async function dropClipAction(_: FormResult, f: FormData): Promise<FormResult> {
  const clip = id(f, "id");
  if (!clip) return say(false, LOST);
  const r = await change("run_clip_drop", { p_id: clip });
  if (r.ok) revalidatePath(OFFICE_PAGE, "page");
  return after(r, "Video removed.");
}
