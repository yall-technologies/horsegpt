"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { isAttachment, type Attachment } from "../domain/attachment";
import { sendAttachments } from "../services/send-attachments";

// Sends what the attach bar uploaded. The database checks the folder, the kind and every other rule.
export async function sendAttachmentsAction(input: {
  thread: string; body: string; files: Attachment[]; transcript: string | null; clientId: string;
}): Promise<{ error?: string }> {
  if (!isUuid(input.thread) || !Array.isArray(input.files) || !input.files.every(isAttachment)) return { error: "Reload the page and try again." };
  const r = await sendAttachments(input.thread, input.body.trim(), input.files, input.transcript?.trim() || null, isUuid(input.clientId) ? input.clientId : null);
  if (!r.ok) return { error: r.error };
  revalidatePath(`/messages/${input.thread}`);
  return {};
}
