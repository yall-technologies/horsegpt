"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { setFollowRow } from "@/lib/data/social";
import { ownRef } from "@/lib/horse-ref";

export type FollowState = { following: boolean; error?: string };

export async function followHorse(was: FollowState, form: FormData): Promise<FollowState> {
  if (!(await getMe())) return { ...was, error: "Sign in again." };
  const id = ownRef(String(form.get("animal") ?? ""));
  const on = form.get("follow") === "1";
  if (!id) return { ...was, error: "Reload the page and try again." };
  const r = await setFollowRow("animal", id, on);
  if (!r.ok) return { following: !on, error: r.error };
  revalidatePath("/horses", "layout");
  return { following: on };
}
