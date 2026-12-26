"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { getUnits } from "@/lib/data/riding";
import { readHeight } from "../domain/height";
import type { StoryState } from "../domain/milestone";
import { editable } from "../services/editable";

/** One height a day: measuring again the same day replaces that day's. */
export async function saveHeight(_: StoryState, form: FormData): Promise<StoryState> {
  const unit = (await getUnits()).height;
  const inches = readHeight(String(form.get("height") ?? ""), unit);
  if (!inches) return { ok: false, message: unit === "cm" ? "Type the height in centimeters, like 157." : "Type the height in hands, like 15.2. The number after the point is 0 to 3." };
  const day = String(form.get("day") ?? "");
  if (!day || Number.isNaN(Date.parse(day)) || day > todayIn(await getTz())) return { ok: false, message: "Pick the day it was measured. It can't be in the future." };
  const animal = String(form.get("animal") ?? "");
  const sb = await editable(animal);
  if (!sb) return { ok: false, message: "Only owners and people with Can edit can change this." };
  const { error } = await sb.from("horse_heights").upsert({ animal_id: animal, inches, measured_on: day }, { onConflict: "animal_id,measured_on" });
  if (error) return { ok: false, message: "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Height saved." };
}
