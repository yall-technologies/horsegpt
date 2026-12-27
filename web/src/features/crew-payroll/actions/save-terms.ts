"use server";
import { after, saveRow } from "@core/data/rows";
import { isState } from "@core/config/states";
import { day, id, LOST, maybe, say, text, ticked, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, WORK_KIND } from "../config/limits";

const WHY_LETTERS = 3;
/** What differs for one worker. Never a tax, visa or bank number. */
export async function saveTerms(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), crew = id(f, "crew_id"), state = text(f, "work_state"), off = ticked(f, "no_overtime"), why = words(f, "no_overtime_why", FIELD.why);
  const from = day(f, "started_on"), to = day(f, "ended_on");
  if (!crew) return say(false, LOST);
  if (state && !isState(state)) return say(false, "Pick a state from the list.");
  if (off && (why ?? "").length < WHY_LETTERS) return say(false, "Type why they get no overtime, like which rule leaves them out.");
  if (from && to && to < from) return say(false, "The last day can't come before the first.");
  const r = await saveRow("crew_terms", row, {
    ...(row ? {} : { crew_id: crew }), work_state: state || null, work_kind: maybe(f, "work_kind", keysOf(WORK_KIND)), no_overtime: off, no_overtime_why: off ? why : null, under_18: ticked(f, "under_18"), h2a: ticked(f, "h2a"),
    student: ticked(f, "student"), started_on: from, ended_on: to, emergency_name: words(f, "emergency_name", FIELD.name), emergency_phone: words(f, "emergency_phone", FIELD.phone),
  });
  return after(r, "Saved.", "/crew", "/crew/papers", "/crew/people/[id]");
}
