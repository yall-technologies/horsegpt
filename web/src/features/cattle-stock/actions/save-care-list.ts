"use server";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { say, text, type FormResult } from "../domain/form";
import { readSteps } from "../domain/log-lines";
import { after } from "../services/after";

export async function saveCareListAction(_: FormResult, f: FormData): Promise<FormResult> {
  const name = text(f, "name", TEXT.name), steps = readSteps(text(f, "steps", TEXT.notes));
  if (!name) return say(false, "Name the list, like Branding day.");
  if (!steps.length) return say(false, "Add at least one step.");
  return after(await change("stock_care_list_save", { p_name: name, p_steps: steps }), `Saved ${name}.`);
}
