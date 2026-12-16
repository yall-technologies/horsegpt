"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { REPORT_REASONS } from "@/lib/safety";
import { COMMENT_MAX, MESSAGE_MAX, isReaction, isUuid } from "@/lib/social-core";
import { addComment, deleteComment, deletePost, reactToPost, readAllNotifications } from "./social";
import { answerRequest, sendMessage, startThread } from "./messages";

// Server actions for the feed, messages, notifications and reporting a post, comment or message.
export type FormState = { error?: string; done?: boolean; text?: string };

export async function commentAction(_: FormState, form: FormData): Promise<FormState> {
  const post = String(form.get("post") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, COMMENT_MAX);
  if (!isUuid(post)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a comment first." };
  const r = await addComment(post, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/feed/${post}`);
  return { done: true };
}

export async function reactAction(form: FormData) {
  const post = String(form.get("post") ?? "");
  const reaction = String(form.get("reaction") ?? "");
  const off = form.get("off") === "1";
  if (!isUuid(post) || !isReaction(reaction)) return;
  await reactToPost(post, off ? null : reaction);
  revalidatePath("/feed", "layout");
}

export async function deletePostAction(form: FormData) {
  const post = String(form.get("post") ?? "");
  if (isUuid(post)) await deletePost(post);
  revalidatePath("/feed", "layout");
  redirect("/feed");
}

export async function deleteCommentAction(form: FormData) {
  const id = String(form.get("comment") ?? "");
  const post = String(form.get("post") ?? "");
  if (isUuid(id)) await deleteComment(id);
  revalidatePath(`/feed/${isUuid(post) ? post : ""}`);
}

export async function readAllAction() {
  await readAllNotifications();
  revalidatePath("/notifications");
}

// ---- messages ----
export async function sendAction(_: FormState, form: FormData): Promise<FormState> {
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, MESSAGE_MAX);
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write a message first." };
  const r = await sendMessage(thread, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/messages/${thread}`);
  return { done: true };
}

export async function startAction(_: FormState, form: FormData): Promise<FormState> {
  const to = String(form.get("to") ?? "");
  const body = String(form.get("body") ?? "").trim().slice(0, MESSAGE_MAX);
  if (!isUuid(to)) return { error: "Pick who to message first." };
  if (!body) return { error: "Write a message first.", text: body };
  const me = await getMe();
  if (me?.userId === to) return { error: "That's you. Pick someone else." };
  const r = await startThread(to, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath("/messages");
  redirect(`/messages/${r.data}`);
}

export async function answerAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const accept = form.get("accept") === "1";
  if (!isUuid(thread)) redirect("/messages");
  await answerRequest(thread, accept);
  revalidatePath("/messages", "layout");
  redirect(accept ? `/messages/${thread}` : "/messages?box=requests");
}

// ---- reporting a post, comment or message ----
// report_item(p_kind 'post'|'comment'|'message'|'member'|..., p_id, p_reason, p_note) takes these kinds (migration
// 20261216140000). If the item is gone, the report goes in about the member who wrote it, with the item named in the note.
const KINDS = ["post", "comment", "message", "member"] as const;
export async function reportSocialAction(_: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const owner = String(form.get("owner") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 900);
  if (!(KINDS as readonly string[]).includes(kind) || !isUuid(id) || !isUuid(owner)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const sb = await supabaseServer();
  const limit = (m: string) => m.includes("HG_REPORT_LIMIT");
  try {
    let { error } = await sb.rpc("report_item", { p_kind: kind, p_id: id, p_reason: reason, p_note: note || null });
    if (error && kind !== "member" && !limit(error.message ?? "")) {
      ({ error } = await sb.rpc("report_item", { p_kind: "member", p_id: owner, p_reason: reason, p_note: `[About a ${kind}: ${id}] ${note}`.trim().slice(0, 1000) }));
    }
    if (error) {
      if (limit(error.message ?? "")) return { error: "You've sent 10 reports today. You can send more tomorrow, or email support@horsegpt.com." };
      if ((error.message ?? "").includes("HG_OWN_ITEM")) return { error: "You can't report your own post or message." };
      return { error: "The report didn't send. Try again." };
    }
  } catch {
    return { error: "The report didn't send. Check your signal and try again." };
  }
  return { done: true };
}
