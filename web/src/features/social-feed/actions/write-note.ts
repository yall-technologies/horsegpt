"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const WEB = /^https:\/\/\S+$/;

export async function writeNote(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post"), body = field(form, "body"), source = field(form, "source");
  if (!isUuid(post)) return STALE;
  if (!body) return { ok: false, message: "Write the note first." };
  if (source && !WEB.test(source)) return { ok: false, message: "The link must start with https://" };
  return told(await send("note_write", { p_post: post, p_body: body, p_source: source || null }), "Added. It shows on the post once enough members say it helps.");
}
