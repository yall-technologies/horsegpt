"use server";
import { supabaseService } from "@core/supabase/service";
import { readFinderNote } from "../domain/finder-note";
import type { StoryState } from "../domain/milestone";
import { tagToken } from "../domain/tag-view";
import { visitorKey } from "../services/visitor-key";

/** A note from whoever scanned the tag. They don't need an account. */
export async function tellOwner(_: StoryState, form: FormData): Promise<StoryState> {
  const read = readFinderNote(form);
  if (!read.ok) return read;
  const token = tagToken(form.get("token"));
  const svc = supabaseService();
  if (!token || !svc) return { ok: false, message: "The note didn't send. Call a number on this page instead." };
  const { error } = await svc.rpc("horse_tag_tell", { p_token: token, p_body: read.values.body, p_reach: read.values.reach, p_place: read.values.place, p_visitor: await visitorKey() });
  if (error?.message.includes("HG_LIMIT")) return { ok: false, message: "This tag has taken all the notes it can for now. Call a number on this page instead." };
  if (error?.message.includes("HG_NOT_FOUND")) return { ok: false, message: "This tag was switched off, so the note didn't send." };
  if (error) return { ok: false, message: "The note didn't send. Check your signal and try again." };
  return { ok: true, message: "Sent. The owner has your note." };
}
