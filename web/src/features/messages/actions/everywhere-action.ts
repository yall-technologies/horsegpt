"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { STORAGE_KINDS } from "../domain/storage-kinds";
import { everywhereTool } from "../services/everywhere-tool";

// W36 forms: pick a chat background (or plain), use my own photo, and clear my uploads by chat and kind.
export async function everywhereAction(form: FormData) {
  const tool = String(form.get("tool") ?? "");
  const thread = String(form.get("thread") ?? "");
  if (tool === "theme" && isUuid(thread)) {
    const key = String(form.get("key") ?? "");
    const photo = String(form.get("photo") ?? "");
    await everywhereTool("theme", { thread, key: key || null, photo: photo || null });
    revalidatePath(`/messages/${thread}`, "layout");
  }
  if (tool === "clear") {
    const kind = String(form.get("kind") ?? "");
    await everywhereTool("clear", { thread: isUuid(thread) ? thread : null, kind: STORAGE_KINDS.some((k) => k === kind) ? kind : null });
    revalidatePath("/messages/settings/storage");
  }
}
