"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { createVideoLog } from "@features/video-ai/server";
import { getTz } from "@core/config/tz";
import { getMe, supabaseServer } from "@core/supabase/server";
import { readVideo } from "../domain/horse-video";
import type { StoryState } from "../domain/milestone";
import { editable } from "../services/editable";
import { saveVideoLink } from "../services/save-video-link";

/** Keeps a video on the horse: an uploaded one as a ride video, a linked one as its link. Tied to the result it shows when one is picked. */
export async function addVideo(_: StoryState, form: FormData): Promise<StoryState> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in again to save the video." };
  const read = readVideo(form, todayIn(await getTz()), me.userId);
  if (!read.ok) return read;
  const animal = String(form.get("animal") ?? "");
  if (!(await editable(animal))) return { ok: false, message: "Only owners and people with Can edit can add videos here." };
  const { day, what, path, result, link } = read.values;
  if (link) {
    const linked = await saveVideoLink(animal, { day, what, result, link });
    revalidatePath("/horses", "layout");
    return linked;
  }
  const saved = await createVideoLog({ animalId: animal, kind: result ? "run" : "ride", onDate: day, what, notes: null, videoPath: path });
  if (!saved.ok) return { ok: false, message: saved.error };
  const tied = result ? await (await supabaseServer()).rpc("horse_video_tie", { p_log: saved.id, p_result: result }) : null;
  revalidatePath("/horses", "layout");
  return tied?.error ? { ok: false, message: "The video is saved, but it isn't on the result yet. Pick the result below." } : { ok: true, message: "Video added." };
}
