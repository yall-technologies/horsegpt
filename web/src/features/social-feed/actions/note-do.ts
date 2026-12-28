"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const DONE: Record<string, string> = { helpful: "Thanks. Counted.", not_helpful: "Thanks. Counted.", report: "Thanks. HorseGPT will look at it.", delete: "Deleted.", hide: "Hidden." };

export async function noteDo(_: ActionResult, form: FormData): Promise<ActionResult> {
  const note = field(form, "note"), what = field(form, "what");
  return isUuid(note) && what in DONE ? told(await send("note_do", { p_note: note, p_what: what }), DONE[what] ?? "") : STALE;
}
