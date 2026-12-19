import "server-only";
import { call } from "./call";
import type { Sent } from "../domain/messages-data-shared";

// One update to every follower, and the count that can be texted (horsegpt.page_update_send). clientId stops doubles.
export type UpdateSent = { update_id: string; message_id: string; in_app_count: number; text_count: number };

export async function sendPageUpdate(page: string, body: string, text: boolean, clientId: string | null): Promise<Sent<UpdateSent>> {
  const r = await call<UpdateSent[]>("page_update_send", { p_page: page, p_body: body, p_text: text, p_client_id: clientId });
  if (!r.ok) return r;
  const row = r.data[0];
  return row ? { ok: true, data: row } : { ok: false, error: "Not sent. Check your signal and tap Send again." };
}
