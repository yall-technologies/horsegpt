"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const FOLDER_MAX = 40;

/** Saves a post to a folder, moves it, or takes it out. */
export async function keepPost(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post");
  if (!isUuid(post)) return STALE;
  const off = field(form, "off") === "1";
  const folder = field(form, "folder").slice(0, FOLDER_MAX) || "Saved";
  return told(await send("post_keep", { p_post: post, p_folder: off ? null : folder }), off ? "Taken out of your saved posts." : `Saved to ${folder}.`);
}
