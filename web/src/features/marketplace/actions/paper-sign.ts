"use server";
import { id, say, text, LOST, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function paperSign(_: FormResult, form: FormData): Promise<FormResult> {
  const paper = id(form, "paper");
  if (!paper) return say(false, LOST);
  const r = await change<string>("deal_paper_sign", { p_paper: paper, p_name: text(form, "name") });
  return after(r, r.ok && r.id === "signed" ? "Signed. Both sides have signed." : "Signed. Waiting for the other side.", `/deal-papers/${paper}`, "/deal-papers");
}
