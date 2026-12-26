"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { readLife } from "../domain/read-life";
import type { StoryState } from "../domain/milestone";
import { editable } from "../services/editable";

export async function saveLife(_: StoryState, form: FormData): Promise<StoryState> {
  const read = readLife(form, todayIn(await getTz()));
  if (!read.ok) return read;
  const animal = String(form.get("animal") ?? "");
  const sb = await editable(animal);
  if (!sb) return { ok: false, message: "Only owners and people with Can edit can change this horse's story." };
  const { error } = await sb.from("horse_life").upsert({ animal_id: animal, ...read.values }, { onConflict: "animal_id" });
  if (error) return { ok: false, message: "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Saved." };
}
