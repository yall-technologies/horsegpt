"use server";
import { revalidatePath } from "next/cache";
import { setChatPrefs } from "../services/set-chat-prefs";

// Show or hide "typing" and "online" to the people I chat with.
export async function chatPrefsAction(form: FormData) {
  await setChatPrefs({ showTyping: form.get("typing") === "on", showOnline: form.get("online") === "on" });
  revalidatePath("/messages/settings");
}
