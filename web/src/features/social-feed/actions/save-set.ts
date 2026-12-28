"use server";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, told } from "../data/form";

const KINDS = ["series", "podcast", "folder"];

/** Makes a series, podcast or shared folder, or changes its name. A new one opens, with the post it was made for already in it. */
export async function saveSet(_: ActionResult, form: FormData): Promise<ActionResult> {
  const kind = field(form, "kind"), id = field(form, "set"), post = field(form, "post"), name = field(form, "name");
  if (!KINDS.includes(kind) || !name) return { ok: false, message: "Give it a name first." };
  const r = await send<string>("set_save", { p_kind: kind, p_name: name, p_about: field(form, "about") || null, p_id: isUuid(id) ? id : null });
  if (!r.ok || isUuid(id)) return told(r, "Saved.");
  if (isUuid(post)) { const put = await send("set_put", { p_set: r.data, p_post: post, p_on: true }); if (!put.ok) return told(put, ""); }
  redirect(`/feed/sets/${r.data}`);
}
