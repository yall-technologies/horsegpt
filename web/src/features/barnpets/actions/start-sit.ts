"use server";
import { getTz } from "@core/config/tz";
import { after, runDoor } from "@core/data/rows";
import type { Words } from "@core/forms/problems";
import { day, isUuid, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const WORDS: Words = [[/HG_BAD_VALUE: dates/, "Those days don't work. The last day can't have passed, and the sit can't be longer than allowed."]];
/** Lets another member see the care sheet from the first day to the last one. */
export async function startSit(_: FormResult, f: FormData): Promise<FormResult> {
  const who = text(f, "handle", FIELD.handle), pets = [...new Set(f.getAll("pets").filter(isUuid))], from = day(f, "starts_on"), to = day(f, "ends_on");
  if (!who) return say(false, "Type the sitter's @name.");
  if (!pets.length) return say(false, "Pick at least one pet.");
  if (!from || !to) return say(false, "Pick the first and last day.");
  if (to < from) return say(false, "The last day can't be before the first.");
  return after(await runDoor("pet_sit_start", { p_handle: who, p_pets: pets, p_from: from, p_to: to, p_house: text(f, "house_notes", FIELD.house), p_reach: text(f, "reach_me", FIELD.reach), p_tz: await getTz() }, WORDS), "The sitter gets a notice. The sheet opens on the first day.", "/pets/sitting");
}
