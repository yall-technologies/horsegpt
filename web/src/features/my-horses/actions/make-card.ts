"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { ownRef } from "@/lib/horse-ref";
import { getTz } from "@core/config/tz";
import { readCard } from "../domain/card";
import type { StoryState } from "../domain/milestone";
import { cardRules } from "../services/card-rules";
import { createCard } from "../services/create-card";

export async function makeCard(_: StoryState, form: FormData): Promise<StoryState> {
  const animal = String(form.get("animal") ?? "");
  if (!ownRef(animal)) return { ok: false, message: "That horse isn't on your list any more." };
  const read = readCard(form, todayIn(await getTz()), (await cardRules()).daysMax);
  if (!read.ok) return read;
  const made = await createCard(animal, read.values, form.getAll("contact").map(String).filter((id) => ownRef(id)));
  if (!made.ok) return made;
  revalidatePath("/horses", "layout");
  return { ok: true, message: `Card made for ${read.values.label}. Copy its link below.` };
}
