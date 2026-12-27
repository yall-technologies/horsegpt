"use server";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { getHaulPost } from "@/lib/data/travel";
import { editHaulPost } from "../data/haul-requests";
import { no, text, type FormResult } from "../domain/form";
import { refresh } from "../server/haul-shared";

export async function reopenHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const post = await getHaulPost(text(f, "post"));
  if (!post?.mine) return no("That post isn't there any more.");
  if (post.leaveOn < todayIn(await getTz())) return no("That day has passed. Change the date with Edit post first.");
  const r = await editHaulPost(post.id, { status: "open" });
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: "Your post is open again." };
}
