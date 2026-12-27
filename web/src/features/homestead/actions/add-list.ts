"use server";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, pick, say, text, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, LIST_KIND } from "../config/limits";

export async function addList(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), kind = pick(f, "kind", keysOf(LIST_KIND)), name = text(f, "name", FIELD.name);
  if (!place || !kind) return say(false, LOST);
  return after(await saveRow("homestead_lists", null, { place_id: place, kind, name: name || LIST_KIND[kind] }), "Added.", "/homestead/lists");
}
