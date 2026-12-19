"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { socialLimits } from "../config/limits";
import { isReaction, isUuid } from "../domain/social-core";
import { addCommentPlus, addWord, editComment, pinComment, reactComment, removeWord, setCommentsOff } from "./comment-data";

// Server actions for W31 comments plus. Each re-checks the member; row security and the trigger do the rest.
export type CommentState = { error?: string; done?: boolean; text?: string };
type Out = { ok: true } | { ok: false; error: string };
const id = (f: FormData, k: string) => { const v = String(f.get(k) ?? ""); return isUuid(v) ? v : null; };

async function run(post: string | null, work: (me: string) => Promise<Out>, text?: string): Promise<CommentState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const r = await work(me.userId);
  if (!r.ok) return { error: r.error, text };
  revalidatePath(post ? `/feed/${post}` : "/settings/comment-words");
  return { done: true };
}

export async function replyAction(_: CommentState, f: FormData): Promise<CommentState> {
  const post = id(f, "post");
  const body = String(f.get("body") ?? "").trim().slice(0, (await socialLimits()).social_comment_max_chars);
  const photo = f.get("photo");
  if (!post) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write something first." };
  return run(post, (me) => addCommentPlus(me, { post, body, parent: id(f, "parent"), photo: photo instanceof File ? photo : null, actor: id(f, "actor_page_id") }), body);
}
export async function editCommentAction(_: CommentState, f: FormData): Promise<CommentState> {
  const post = id(f, "post"), c = id(f, "comment");
  const body = String(f.get("body") ?? "").trim().slice(0, (await socialLimits()).social_comment_max_chars);
  if (!post || !c || !body) return { error: "Write something first." };
  return run(post, () => editComment(c, body), body);
}
export async function commentToolAction(f: FormData) {
  const post = id(f, "post"), c = id(f, "comment");
  const what = String(f.get("do") ?? "");
  if (!post) return;
  if (what === "comments_off" || what === "comments_on") { await run(post, () => setCommentsOff(post, what === "comments_off")); return; }
  if (!c) return;
  if (what === "pin" || what === "unpin") await run(post, () => pinComment(c, what === "pin"));
  const kind = String(f.get("reaction") ?? "");
  if (what === "react") await run(post, () => reactComment(c, isReaction(kind) && f.get("off") !== "1" ? kind : null));
}
export async function wordAction(_: CommentState, f: FormData): Promise<CommentState> {
  const word = String(f.get("word") ?? "").trim();
  if (!word) return { error: "Type a word first." };
  return run(null, () => (f.get("do") === "remove" ? removeWord(word) : addWord(word)));
}
