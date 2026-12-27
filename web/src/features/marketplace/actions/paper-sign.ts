"use server";
import { id, say, text, LOST, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function paperSign(_: FormResult, form: FormData): Promise<FormResult> {
  const paper = id(form, "paper");
  const words = text(form, "words");
  if (!paper || !/^[0-9a-f]{32}$/.test(words)) return say(false, LOST);
  const r = await change<string>("deal_paper_sign", { p_paper: paper, p_name: text(form, "name"), p_words: words });
  return after(r, r.ok && r.id === "signed" ? "Signed. Both sides have signed." : "Signed. Waiting for the other side.", `/deal-papers/${paper}`, "/deal-papers", "/market/parent");
}
