"use server";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { after, saveRow } from "@core/data/rows";
import { id, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Starts a household, or renames the member's own. The database puts whoever starts it in as its first person. */
export async function saveHome(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), label = text(f, "place_label", FIELD.name);
  if (!label) return say(false, "Give your household a name.");
  return after(await saveRow("homestead_places", row, row ? { place_label: label } : { owner_id: (await db()).userId, place_label: label, tz: await getTz() }), "Saved.", "/homestead", "/homestead/people");
}
