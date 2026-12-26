"use server";
import { aiDraft } from "@core/desk/ai-draft";
import { myDeskPages } from "@core/desk/pages";
import { proSwitches } from "../data/switches";
import { draftNotes } from "../domain/draft";
import { NOTES_MAX } from "../domain/lengths";

/** Turns a few typed words into the four boxes. Nothing is saved: the professional reads it first. */
export async function draftVisit(words: string): Promise<{ ok: true; draft: NonNullable<ReturnType<typeof draftNotes>> } | { ok: false; error: string }> {
  const typed = String(words).trim().slice(0, NOTES_MAX);
  if (!typed) return { ok: false, error: "Type a few words about the visit first." };
  if (!(await proSwitches()).aiNotes || !(await myDeskPages()).length) return { ok: false, error: "Reload the page and try again." };
  return aiDraft("pro.visit_note", typed, draftNotes);
}
