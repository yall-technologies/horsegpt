"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { addToHighlight, createStory } from "./story-data";

export type StoryState = { error?: string; done?: boolean };
const AUD = new Set(["public", "members", "followers"]);

export async function createStoryAction(_: StoryState, f: FormData): Promise<StoryState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const path = String(f.get("media_path") ?? "");
  if (!path.startsWith(`${me.userId}/stories/`)) return { error: "Pick a photo or video first." };
  const audience = String(f.get("audience") ?? "public");
  const r = await createStory({
    media_path: path, media_kind: f.get("media_kind") === "video" ? "video" : "photo",
    caption: String(f.get("caption") ?? "").trim() || null, audience: AUD.has(audience) ? audience : "public",
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/feed");
  redirect(`/stories/${me.userId}`);
}

export async function highlightAction(_: StoryState, f: FormData): Promise<StoryState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(f.get("story") ?? "");
  const title = String(f.get("title") ?? "").trim();
  if (!isUuid(id) || !title) return { error: "Name the highlight." };
  const r = await addToHighlight(id, title);
  if (!r.ok) return { error: r.error };
  revalidatePath("/stories", "layout");
  return { done: true };
}
