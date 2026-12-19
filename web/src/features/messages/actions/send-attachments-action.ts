"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { isAttachment, type Attachment } from "../domain/attachment";
import { sendAttachments } from "../services/send-attachments";
import { protectTool } from "../services/protect-tool";

// Sends what the attach bar uploaded (as View once when picked). The database checks the folder, the kind and every
// other rule, including no View once in a chat with a member under 18.
export async function sendAttachmentsAction(input: {
  thread: string; body: string; files: Attachment[]; transcript: string | null; clientId: string; viewOnce?: boolean;
}): Promise<{ error?: string }> {
  if (!isUuid(input.thread) || !Array.isArray(input.files) || !input.files.every(isAttachment)) return { error: "Reload the page and try again." };
  const clientId = isUuid(input.clientId) ? input.clientId : null;
  const r = input.viewOnce ? await protectTool("view_once_send", { thread: input.thread, files: input.files, clientId })
    : await sendAttachments(input.thread, input.body.trim(), input.files, input.transcript?.trim() || null, clientId);
  if (!r.ok) return { error: r.error };
  revalidatePath(`/messages/${input.thread}`);
  return {};
}
