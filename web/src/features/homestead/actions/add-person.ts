"use server";
import { after, runDoor, saveRow } from "@core/data/rows";
import type { Words } from "@core/forms/problems";
import { id, LOST, pick, say, text, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, ROLE } from "../config/limits";

const WORDS: Words = [[/HG_PARENT/, "Someone under 18 can join only when their linked parent is in the household, or asks them."], [/HG_BAD_VALUE: role/, "Someone under 18 joins as a child."]];
/** Adds someone: by their @name, so they share the household, or by name only. */
export async function addPerson(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), name = text(f, "name", FIELD.name), role = pick(f, "role", keysOf(ROLE)), handle = text(f, "handle", FIELD.handle);
  if (!place || !role) return say(false, LOST);
  if (!name) return say(false, "Type their name.");
  if (!handle) return after(await saveRow("homestead_people", null, { place_id: place, name, role }), "Added.", "/homestead/people");
  const r = await runDoor<string>("home_invite", { p_place: place, p_handle: handle, p_name: name, p_role: role }, WORDS);
  return after(r, r.ok && r.id === "in" ? "Added." : "Asked. They're in as soon as they say yes.", "/homestead/people");
}
