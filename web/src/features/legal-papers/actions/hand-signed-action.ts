"use server";
import { change } from "../data/call";
import { id as idIn, LOST, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Writes down that a printed copy was signed by hand. */
export async function handSignedAction(_: FormResult, f: FormData): Promise<FormResult> {
  const paper = idIn(f, "paper"), on = text(f, "on", "2026-01-01".length);
  if (!paper) return say(false, LOST);
  if (!DAY.test(on)) return say(false, "Pick the day it was signed.");
  return after(await change("paper_hand_signed", { p_paper: paper, p_on: on }), "Marked as signed. Keep the printed copy somewhere safe.");
}
