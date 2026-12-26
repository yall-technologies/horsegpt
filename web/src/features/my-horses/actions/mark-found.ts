"use server";
import { revalidatePath } from "next/cache";
import type { StoryState } from "../domain/milestone";
import { closeAlert } from "../services/close-alert";
import { editable } from "../services/editable";

export async function markFound(_: StoryState, form: FormData): Promise<StoryState> {
  const animal = String(form.get("animal") ?? "");
  if (!(await editable(animal))) return { ok: false, message: "Only owners and people with Can edit can close this." };
  if (!(await closeAlert(animal))) return { ok: false, message: "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Marked found. The alert is closed." };
}
