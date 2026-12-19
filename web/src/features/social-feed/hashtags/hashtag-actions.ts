"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { followHub, followTag } from "./hashtag-data";

// Follow or unfollow a #tag or a hub (W34).
export async function followTagAction(f: FormData) {
  const id = String(f.get("id") ?? "");
  if (!(await getMe()) || !isUuid(id)) return;
  const on = f.get("on") === "1";
  await (f.get("kind") === "hub" ? followHub(id, on) : followTag(id, on));
  revalidatePath("/tags", "layout");
  revalidatePath("/hubs", "layout");
}
