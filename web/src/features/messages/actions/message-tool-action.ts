"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { reactMessage } from "../services/react-message";
import { pinMessage } from "../services/pin-message";
import { saveMessage } from "../services/save-message";

// One tap in the message actions sheet: react (any emoji), pin or save, on or off. The database checks every rule.
export async function messageToolAction(form: FormData) {
  const id = String(form.get("message") ?? "");
  const thread = String(form.get("thread") ?? "");
  const on = form.get("on") === "1";
  const tool = String(form.get("tool") ?? "");
  if (!isUuid(id)) return;
  if (tool === "react") await reactMessage(id, String(form.get("emoji") ?? "").trim(), on);
  if (tool === "pin") await pinMessage(id, on);
  if (tool === "save") await saveMessage(id, on);
  revalidatePath(isUuid(thread) ? `/messages/${thread}` : "/messages/saved");
}
