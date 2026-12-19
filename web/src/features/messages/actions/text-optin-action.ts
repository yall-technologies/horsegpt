"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { setTextOptin } from "../services/set-text-optin";

// Text me updates / Stop texts on a page's channel (M10). Logged by the database.
export async function textOptinAction(form: FormData): Promise<void> {
  const page = String(form.get("page") ?? "");
  if (!isUuid(page)) return;
  await setTextOptin(page, form.get("on") === "1");
  revalidatePath(`/messages/p/${page}`);
}
