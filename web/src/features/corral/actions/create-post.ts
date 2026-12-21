"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function createPost(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const body = String(form.get("body") ?? "");
  const media = String(form.get("media_kind") ?? "none");
  const sb = await supabaseServer();
  await sb.rpc("corral_create_post", { p_body: body, p_media_kind: media, p_media_path: null, p_group: null });
  revalidatePath("/corral");
  redirect("/corral");
}
