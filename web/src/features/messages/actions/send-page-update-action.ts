"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { sendPageUpdate } from "../services/send-page-update";

// Message followers (M09). The database checks the team, the limit and the text list; the counts come back for the
// result line.
export async function sendPageUpdateAction(_: FormState, form: FormData): Promise<FormState> {
  const page = String(form.get("page") ?? "");
  const body = String(form.get("body") ?? "").trim();
  const clientId = String(form.get("client_id") ?? "");
  if (!isUuid(page)) return { error: "Reload the page and try again." };
  if (!body) return { error: "Write the update first." };
  const r = await sendPageUpdate(page, body, form.get("text") === "on", isUuid(clientId) ? clientId : null);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/messages/p/${page}`);
  const texts = r.data.text_count > 0 ? ` ${r.data.text_count} can get it by text.` : "";
  return { done: true, note: `Sent to ${r.data.in_app_count} followers in the app.${texts}` };
}
