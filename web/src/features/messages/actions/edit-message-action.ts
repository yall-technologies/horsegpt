"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { editMessage } from "../services/edit-message";

// Saves an edit to my own message and goes back to the conversation. The old text is kept by the database.
export async function editMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("message") ?? "");
  const thread = String(form.get("thread") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(id) || !isUuid(thread)) return { error: "Reload the page and try again." };
  const r = await editMessage(id, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath(`/messages/${thread}`);
  redirect(`/messages/${thread}`);
}
