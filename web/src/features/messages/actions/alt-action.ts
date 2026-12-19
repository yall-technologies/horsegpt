"use server";
import { redirect } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { setAlt } from "../services/set-alt";

// "Describe photo": the sender's words for one photo or video (read aloud by screen readers, found by photo search).
export async function altAction(_: FormState, form: FormData): Promise<FormState> {
  const message = String(form.get("message") ?? "");
  const thread = String(form.get("thread") ?? "");
  const path = String(form.get("path") ?? "");
  if (!isUuid(message) || !isUuid(thread) || !path) return { error: "Reload the page and try again." };
  const r = await setAlt(message, path, String(form.get("alt") ?? ""));
  if (!r.ok) return { error: r.error };
  redirect(`/messages/${thread}#m-${message}`);
}
