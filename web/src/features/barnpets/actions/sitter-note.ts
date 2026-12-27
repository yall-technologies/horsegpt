"use server";
import { getTz } from "@core/config/tz";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, pick, say, text, type FormResult } from "@core/forms/read";
import { CARE, FIELD, keysOf } from "../config/limits";

/** A sitter, or a farm helper who can't change the pet, writes down what they did. */
export async function sitterNote(_: FormResult, f: FormData): Promise<FormResult> {
  const pet = id(f, "pet_id"), kind = pick(f, "kind", keysOf(CARE));
  if (!pet || !kind) return say(false, LOST);
  return after(await runDoor("pet_care_log", { p_pet: pet, p_kind: kind, p_title: text(f, "title", FIELD.title) || CARE[kind], p_notes: text(f, "notes", FIELD.note), p_tz: await getTz() }), "Written down for the owner.", "/pets/[id]");
}
