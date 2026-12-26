"use server";
import { change } from "../data/call";
import { after } from "../services/after";
import { id, LOST, say, slug, type FormResult } from "../domain/form";

export async function agreeAction(_: FormResult, f: FormData): Promise<FormResult> {
  const edit = id(f, "id");
  if (!edit) return say(false, LOST);
  const r = await change<boolean>("event_edit_agree", { p_edit: edit });
  return after(r, r.ok && r.id ? "Fixed. Thanks." : "Counted. Thanks.", `/events/${slug(f)}`);
}
