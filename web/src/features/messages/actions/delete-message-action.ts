"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { deleteMessage } from "../services/delete-message";

// Deletes one of my own messages (the database checks it is mine).
export async function deleteMessageAction(form: FormData) {
  const id = String(form.get("message") ?? "");
  const thread = String(form.get("thread") ?? "");
  if (isUuid(id)) await deleteMessage(id);
  revalidatePath(`/messages/${isUuid(thread) ? thread : ""}`);
}
