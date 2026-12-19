"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { saveFollowContact } from "./contact-data";

export type ContactState = { saved?: boolean; error?: string };

// A follower switches "share my contact" and "texts OK" for one page they follow.
export async function setContactAction(_: ContactState, form: FormData): Promise<ContactState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(form.get("profile") ?? "");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const share = form.get("share") === "on";
  const text = share && form.get("text") === "on";
  const r = await saveFollowContact(id, { share, text });
  if (!r.ok) return { error: r.missing ? "This isn't switched on yet. Nothing was saved." : "That didn't go through. Check your signal and try again." };
  revalidatePath("/profiles", "layout");
  revalidatePath("/settings/contact");
  return { saved: true };
}
