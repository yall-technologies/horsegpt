"use server";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id, LOST, say, type FormResult } from "../domain/form";

/** Counts the visit, then sends the member to the link the show office saved. */
export async function openClipAction(_: FormResult, f: FormData): Promise<FormResult> {
  const clip = id(f, "id");
  if (!clip) return say(false, LOST);
  const r = await change<string>("run_clip_opened", { p_id: clip });
  if (!r.ok) return say(false, r.error);
  if (!r.id.startsWith("https://")) return say(false, LOST);
  redirect(r.id);
}
