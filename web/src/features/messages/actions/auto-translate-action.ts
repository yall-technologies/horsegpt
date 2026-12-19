"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { setAutoTranslate } from "../services/set-auto-translate";

// Turn auto-translate on (into one language) or off for one conversation. The database checks the language list.
export async function autoTranslateAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const lang = String(form.get("lang") ?? "");
  if (!isUuid(thread)) return;
  await setAutoTranslate(thread, lang || null);
  revalidatePath(`/messages/${thread}`);
}
