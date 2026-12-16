"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { isMissing } from "./safe";

export type FollowState = { following?: boolean; notOpen?: boolean; error?: string };

// NEW (backend thread): horsegpt.follow_profile(p_profile uuid, p_follow boolean)
export async function setFollow(_: FollowState, form: FormData): Promise<FollowState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(form.get("profile") ?? "");
  const follow = form.get("follow") === "1";
  const sb = await supabaseServer();
  try {
    const { error } = await sb.rpc("follow_profile", { p_profile: id, p_follow: follow });
    if (error) return isMissing(error) ? { notOpen: true, following: !follow } : { error: "That didn't go through. Try again.", following: !follow };
  } catch {
    return { error: "That didn't go through. Check your signal.", following: !follow };
  }
  revalidatePath(`/profiles`);
  return { following: follow };
}
