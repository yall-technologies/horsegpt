"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { isMissing } from "./safe";

export type FollowState = { following?: boolean; notOpen?: boolean; error?: string };

// Backend: horsegpt.follows (row security: your own rows; insert only target_kind/target_id, source 'manual').
// Follow = insert (a repeat is ignored); unfollow = delete your row.
export async function setFollow(_: FollowState, form: FormData): Promise<FollowState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const id = String(form.get("profile") ?? "");
  const follow = form.get("follow") === "1";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "That page wasn't found.", following: !follow };
  const sb = await supabaseServer();
  try {
    const { error } = follow
      ? await sb.from("follows").upsert({ target_kind: "profile", target_id: id }, { onConflict: "follower,target_kind,target_id", ignoreDuplicates: true })
      : await sb.from("follows").delete().eq("follower", me.userId).eq("target_kind", "profile").eq("target_id", id);
    if (error) return isMissing(error) ? { notOpen: true, following: !follow } : { error: "That didn't go through. Try again.", following: !follow };
  } catch {
    return { error: "That didn't go through. Check your signal.", following: !follow };
  }
  revalidatePath(`/profiles`);
  return { following: follow };
}
