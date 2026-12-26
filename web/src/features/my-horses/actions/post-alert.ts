"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { readAlert } from "../domain/alert";
import type { StoryState } from "../domain/milestone";
import { openAlert } from "../services/open-alert";

export async function postAlert(_: StoryState, form: FormData): Promise<StoryState> {
  const read = readAlert(form, todayIn(await getTz()));
  if (!read.ok) return read;
  const done = await openAlert(String(form.get("animal") ?? ""), read.values);
  if (!done.ok) return done;
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Posted. Members can see it now." };
}
