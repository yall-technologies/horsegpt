"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const FOLDER_MAX = 40;

/** Keeps a story past its day in a named highlight, or takes it out with an empty name. */
export async function setHighlight(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post"), name = field(form, "name").slice(0, FOLDER_MAX);
  if (!isUuid(post)) return STALE;
  return told(await send("story_highlight_set", { p_post: post, p_name: name }), name ? `Kept in ${name}.` : "Taken out of your highlights.");
}
