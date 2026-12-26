"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/social-core";
import { liveNumbers } from "@core/policy/live";
import { send } from "../data/call";
import { field } from "../data/form";

const refresh = () => revalidatePath("/groups", "layout");
export type GroupPostState = { error?: string; done?: boolean; text?: string; note?: string };

/** A few words straight to the group. Photos, polls and the rest go through the full post form. */
export async function postToGroup(_: GroupPostState, form: FormData): Promise<GroupPostState> {
  const group = field(form, "group"), body = field(form, "body");
  const { post_length: max } = await liveNumbers(["post_length"]);
  if (!isUuid(group)) return { error: "Reload the page and try again.", text: body };
  if (!body) return { error: "Write something first." };
  if (body.length > max) return { error: `That's too long. Keep it under ${max} letters.`, text: body };
  const r = await send<string>("post_write", { p: { id: crypto.randomUUID(), body, audience: "group", ref: group } }, "You've posted a lot today. You can post again tomorrow.");
  if (!r.ok) return { error: r.error, text: body };
  refresh();
  return { done: true, note: r.data === "waiting" ? "Sent. A group admin puts it up after a look." : undefined };
}
