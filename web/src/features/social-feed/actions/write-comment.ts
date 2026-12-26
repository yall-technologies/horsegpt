"use server";
import { getMe } from "@core/supabase/server";
import { isUuid } from "@/lib/social-core";
import { storePostMedia } from "@/lib/data/social";
import { send } from "../data/call";
import { field, postsChanged } from "../data/form";

export type CommentState = { error?: string; done?: boolean; text?: string };
const DAILY = "You've commented a lot today. Try again tomorrow.";
const SOUND_NAME = /\.(m4a|mp3|webm|ogg|wav)$/i;
const VOICE = "Voice note";
const PHOTO = /^image\/(jpeg|png|webp)$/;

export async function writeComment(_: CommentState, form: FormData): Promise<CommentState> {
  const post = field(form, "post"), words = field(form, "body"), voice = field(form, "voice"), parent = field(form, "parent");
  const body = words || (voice ? VOICE : "");
  const file = form.get("photo");
  if (!isUuid(post)) return { error: "Reload the page and try again.", text: body };
  if (!body) return { error: "Write a comment first." };
  let photo: string | null = SOUND_NAME.test(voice) ? voice : null;
  if (file instanceof File && file.size > 0) {
    if (!PHOTO.test(file.type)) return { error: "Use a JPG, PNG or WebP photo.", text: body };
    const me = await getMe();
    if (!me) return { error: "Sign in again to comment.", text: body };
    const up = await storePostMedia(me.userId, crypto.randomUUID(), 0, file);
    if (!up.ok) return { error: up.error, text: body };
    photo = up.data.path;
  }
  const r = await send("comment_write", { p_post: post, p_body: body, p_parent: isUuid(parent) ? parent : null, p_photo: photo }, DAILY);
  if (!r.ok) return { error: r.error, text: body };
  postsChanged();
  return { done: true };
}
