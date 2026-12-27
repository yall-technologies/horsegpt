"use server";
import { db } from "@core/data/db";
import { after } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { putOnList } from "../services/put-on-list";

/** Puts what a meal needs on the list the member picks, one line each. */
export async function shopForMeal(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), meal = id(f, "id"), list = id(f, "list_id");
  if (!place || !meal || !list) return say(false, LOST);
  const { data } = await (await db()).sb.from("homestead_meals").select("needs").eq("id", meal).eq("place_id", place).maybeSingle();
  const lines = String((data as { needs: string | null } | null)?.needs ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length ? after(await putOnList(place, list, lines), "It's on the list.", "/homestead/lists") : say(false, LOST);
}
