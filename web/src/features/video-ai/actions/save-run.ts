"use server";
import { revalidatePath } from "next/cache";
import { runWrite, type Written } from "../services/run-write";
import type { NewRun } from "../domain/run-types";

/** Saves a filmed run whose video is already in the member's own folder. Sending the same run twice saves it once. */
export async function saveRunVideoAction(run: NewRun): Promise<Written<string>> {
  const r = await runWrite<string>("video_run_save", { p: run });
  if (r.ok) { revalidatePath("/video"); revalidatePath("/tools/runs"); }
  return r;
}
