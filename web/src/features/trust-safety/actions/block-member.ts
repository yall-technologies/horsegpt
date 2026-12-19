"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { isUuid } from "../domain/is-uuid";
import { safeBack } from "../domain/safe-back";

/** Block a member, then go back to the page the member came from. */
export async function blockMember(form: FormData) {
  const id = String(form.get("user_id") ?? "");
  const back = safeBack(form.get("back"));
  if (isUuid(id)) {
    const sb = await supabaseServer();
    await sb.from("blocks").insert({ blocked: id });
  }
  revalidatePath("/", "layout");
  redirect(back);
}
