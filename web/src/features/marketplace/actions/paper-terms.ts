"use server";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function paperTerms(_: FormResult, form: FormData): Promise<FormResult> {
  const paper = id(form, "paper");
  if (!paper) return say(false, LOST);
  return after(await change("deal_paper_terms", { p_paper: paper, p_terms: text(form, "terms", TEXT.body + TEXT.body), p_liens: text(form, "liens", TEXT.long) }),
    "The paper is updated. Both sides sign the new words.", `/deal-papers/${paper}`, "/deal-papers");
}
