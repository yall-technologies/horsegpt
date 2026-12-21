"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function publishPage(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) return;
  const title = String(form.get("title") ?? "");
  const kind = String(form.get("kind") ?? "business");
  const town = String(form.get("town") ?? "");
  const sb = await supabaseServer();
  await sb.rpc("horsepages_publish", { p_title: title, p_kind: kind, p_town: town });
  revalidatePath("/directory");
  revalidatePath("/directory/list");
}
