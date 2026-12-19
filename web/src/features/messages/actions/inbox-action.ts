"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "../domain/is-uuid";
import { inboxTool } from "../services/inbox-tool";

// Folder and spam forms: New folder / rename (back to the folder), Remove folder, Add to folder, Mark as spam / Not spam.
export async function inboxAction(form: FormData) {
  const tool = String(form.get("tool") ?? "");
  const folder = String(form.get("folder") ?? "");
  const thread = String(form.get("thread") ?? "");
  const on = form.get("on") === "1";
  if (tool === "folder_save") {
    const name = String(form.get("name") ?? "").trim();
    if (!name) return;
    const r = await inboxTool("folder_save", { folder: isUuid(folder) ? folder : null, name, keyword: String(form.get("keyword") ?? "") });
    revalidatePath("/messages/folders");
    if (r.ok) redirect(`/messages?folder=${r.data}`);
    return;
  }
  if (tool === "folder_remove" && isUuid(folder)) await inboxTool("folder_remove", { folder });
  if (tool === "folder_put" && isUuid(folder) && isUuid(thread)) await inboxTool("folder_put", { folder, thread, on });
  if (tool === "spam" && isUuid(thread)) await inboxTool("spam", { thread, on });
  revalidatePath("/messages");
  revalidatePath("/messages/folders");
  if (isUuid(thread)) revalidatePath(`/messages/${thread}`);
}
