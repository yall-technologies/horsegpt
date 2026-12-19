import "server-only";
import { call } from "./call";
import type { Attachment } from "../domain/attachment";

// A message with photos, files or a voice recording (horsegpt.dm_send_ex), then the voice transcript if the phone had
// one (horsegpt.dm_set_transcript). A missing transcript never stops the send.
export async function sendAttachments(thread: string, body: string, files: Attachment[], transcript: string | null, clientId: string | null) {
  const r = await call<string>("dm_send_ex", { p_thread: thread, p_body: body || null, p_attachments: files, p_client_id: clientId });
  if (r.ok && transcript) await call<null>("dm_set_transcript", { p_message: r.data, p_text: transcript });
  return r;
}
