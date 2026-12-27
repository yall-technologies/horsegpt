"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, say, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Writes down that a paper is on file. The paper itself stays in the member's own folder. */
export async function savePaper(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), crew = id(f, "crew_id"), paper = id(f, "paper_id"), done = day(f, "done_on"), ends = day(f, "runs_out_on");
  if (!crew || !paper) return say(false, LOST);
  if (!done) return say(false, "Pick the day it was done.");
  const r = await saveRow("crew_paper_marks", row, { ...(row ? {} : { crew_id: crew, paper_id: paper }), done_on: done, runs_out_on: ends, kept_where: words(f, "kept_where", FIELD.line) });
  return after(r, "Saved.", "/crew", "/crew/papers", "/crew/people/[id]");
}
