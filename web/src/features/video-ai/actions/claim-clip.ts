"use server";
import { revalidatePath } from "next/cache";
import { runWrite, type Written } from "../services/run-write";
import { UUID, str } from "../domain/form";

/** A member claims a clip for one of their horses. Answers claimed, or waiting when staff checks it first. */
export async function claimClipAction(f: FormData): Promise<Written<"claimed" | "waiting">> {
  const clip = str(f, "clip"), horse = str(f, "horse");
  if (!UUID.test(clip)) return { ok: false, error: "That clip is gone. Reload the page." };
  if (!UUID.test(horse)) return { ok: false, error: "Pick one of your horses." };
  const r = await runWrite<"claimed" | "waiting">("video_clip_claim", { p_clip: clip, p_animal: horse });
  if (r.ok) revalidatePath("/video/clips");
  return r;
}
