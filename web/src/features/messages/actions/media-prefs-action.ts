"use server";
import { revalidatePath } from "next/cache";
import { setMediaPrefs } from "../services/set-media-prefs";

// Low-data mode (small photo copies first) and HD by default, for me only.
export async function mediaPrefsAction(form: FormData) {
  await setMediaPrefs(form.get("low_data") === "on", form.get("hd_default") === "on");
  revalidatePath("/messages/settings");
}
