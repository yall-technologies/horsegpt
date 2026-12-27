"use server";
import { redirect } from "next/navigation";
import { BOXES } from "../config/limits";
import { change } from "../data/call";
import { templates } from "../data/templates";
import { id as idIn, LOST, say, text, type FormResult } from "../domain/form";
import { readFacts } from "../domain/read-facts";
import { after } from "../services/after";

/** Saves a contract, finished or not, and opens it. */
export async function paperSaveAction(_: FormResult, f: FormData): Promise<FormResult> {
  const paper = idIn(f, "paper"), key = text(f, "template", BOXES.name);
  const t = (await templates(key)).rows[0];
  if (!t) return say(false, LOST);
  const read = readFacts(t.fields, (k) => text(f, `f_${k}`, BOXES.long + 1));
  if ("problem" in read) return say(false, read.problem);
  const r = await change<string>("paper_save", { p_id: paper, p_template: key, p_animal: t.horse === "none" ? null : idIn(f, "horse"), p_facts: read.facts });
  if (!r.ok) return say(false, r.error);
  after(r, "");
  redirect(`/deal-papers/${r.id}`);
}
