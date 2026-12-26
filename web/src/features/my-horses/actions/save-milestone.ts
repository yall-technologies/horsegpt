"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { readMilestone, type StoryState } from "../domain/milestone";
import { writeMilestone } from "../services/write-milestone";

/** Adds a milestone, or changes one when the form carries its id. */
export async function saveMilestone(_: StoryState, form: FormData): Promise<StoryState> {
  const read = readMilestone(form, todayIn(await getTz()));
  if (!read.ok) return read;
  const id = String(form.get("id") ?? "");
  const done = await writeMilestone(String(form.get("animal") ?? ""), id, read.values);
  if (!done.ok) return done;
  revalidatePath("/horses", "layout");
  return { ok: true, message: id ? "Saved." : "It's in the story." };
}
