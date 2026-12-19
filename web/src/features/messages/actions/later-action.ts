"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { REMIND_HOURS } from "../domain/repeat";
import { laterTool } from "../services/later-tool";

// "Remind me" on a message, cancel a scheduled message, or clear a reminder.
export async function laterAction(form: FormData) {
  const id = String(form.get("id") ?? "");
  const tool = form.get("tool");
  const hours = Number(form.get("hours") ?? 0);
  if (!isUuid(id) || (tool !== "remind" && tool !== "cancel" && tool !== "done")) return;
  if (tool === "remind" && !REMIND_HOURS.some((h) => h.hours === hours)) return;
  await laterTool(tool, id, hours);
  revalidatePath("/messages/scheduled");
}
