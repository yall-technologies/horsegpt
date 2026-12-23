"use server";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function openDm(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const other = String(form.get("other_id") ?? "");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("barnline_open_thread", { p_other: other });
  if (typeof data === "string") redirect(`/messages/${data}`);
  if (error) redirect(`/messages/new?to=${encodeURIComponent(other)}&note=not-opened`);
  redirect("/messages");
}
