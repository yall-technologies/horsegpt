"use server";
import { isUuid } from "../domain/is-uuid";
import { stickerCaption } from "../services/sticker-caption";

// "Suggest a caption" on the photo sticker maker: only the member's own words about the photo go to the AI.
export async function stickerCaptionAction(thread: string, about: string): Promise<{ caption?: string; error?: string }> {
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  if (!about.trim()) return { error: "Say a few words about the photo first." };
  return stickerCaption(thread, about.trim());
}
