"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, pick, say, text, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, MEAL } from "../config/limits";

export async function saveMeal(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), on = day(f, "on_date"), meal = pick(f, "meal", keysOf(MEAL)), dish = text(f, "dish", FIELD.body);
  if (!place || !meal) return say(false, LOST);
  if (!dish) return say(false, "Say what you're having.");
  if (!on) return say(false, "Pick a real day.");
  return after(await saveRow("homestead_meals", null, { place_id: place, on_date: on, meal, dish, cook: words(f, "cook", FIELD.name), needs: words(f, "needs", FIELD.needs) }), "Added.", "/homestead", "/homestead/meals");
}
