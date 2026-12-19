"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { setFollowRow } from "../feed/social-data";

export type FollowState = { following?: boolean; notOpen?: boolean; error?: string };

// Follow or unfollow a page (farm, business, event page, rider page) from its profile page.
// Writes horsegpt.follows (target_kind 'profile') under row security: blocked owners refuse it; 200 follows a day.
export async function setFollow(_: FollowState, form: FormData): Promise<FollowState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(form.get("profile") ?? "");
  const follow = form.get("follow") === "1";
  if (!isUuid(id)) return { error: "Reload the page and try again.", following: !follow };
  const r = await setFollowRow("profile", id, follow);
  if (!r.ok) return r.missing ? { notOpen: true, following: !follow } : { error: r.error, following: !follow };
  revalidatePath("/profiles", "layout");
  revalidatePath("/feed");
  return { following: follow };
}
