"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { NOTIFY_LEVELS } from "../domain/notify-level";
import { setNotifyLevel } from "../services/set-notify-level";

// My alerts for one conversation: every message, only when I'm mentioned, or none.
export async function notifyLevelAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const level = NOTIFY_LEVELS.find((l) => l === form.get("level"));
  if (!isUuid(thread) || !level) return;
  await setNotifyLevel(thread, level);
  revalidatePath(`/messages/${thread}`);
}
