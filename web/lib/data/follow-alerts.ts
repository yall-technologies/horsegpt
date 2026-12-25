"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { isUuid } from "@/lib/social-core";

export type AlertState = { on?: boolean; error?: string };

/** Turns results notices on or off for a page the member follows. */
export async function setFollowAlerts(_: AlertState, form: FormData): Promise<AlertState> {
  const me = await getMe();
  const id = String(form.get("profile") ?? "");
  const on = form.get("on") === "1";
  if (!me) return { on: !on, error: "Sign in again." };
  if (!isUuid(id)) return { on: !on, error: "Reload the page and try again." };
  const { data, error } = await (await supabaseServer()).from("follows").update({ alerts: on })
    .eq("follower", me.userId).eq("target_kind", "profile").eq("target_id", id).select("id");
  if (error) return { on: !on, error: "That didn't save. Check your signal and try again." };
  if (!data?.length) return { on: false, error: "Follow this page first." };
  revalidatePath("/profiles", "layout");
  return { on };
}
