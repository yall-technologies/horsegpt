"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { startThread } from "../services/start-thread";

// First message to a member: opens (or reuses) the conversation, sends, then goes to it.
export async function startMessageAction(_: FormState, form: FormData): Promise<FormState> {
  const to = String(form.get("to") ?? "");
  const body = String(form.get("body") ?? "").trim();
  if (!isUuid(to)) return { error: "Pick who to message first." };
  if (!body) return { error: "Write a message first.", text: body };
  const me = await getMe();
  if (me?.userId === to) return { error: "That's you. Pick someone else." };
  const r = await startThread(to, body);
  if (!r.ok) return { error: r.error, text: body };
  revalidatePath("/messages");
  redirect(`/messages/${r.data}`);
}
