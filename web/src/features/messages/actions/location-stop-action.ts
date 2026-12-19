"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { locationTool } from "../services/location-tool";

// Stop sharing my live location now (its points are deleted at once).
export async function locationStopAction(form: FormData) {
  const id = String(form.get("message") ?? "");
  const thread = String(form.get("thread") ?? "");
  if (!isUuid(id)) return;
  await locationTool("stop", id, null);
  if (isUuid(thread)) revalidatePath(`/messages/${thread}`);
}
