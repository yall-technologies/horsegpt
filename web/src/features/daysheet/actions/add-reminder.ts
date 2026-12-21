"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function addReminderAction() {
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("daysheet_staff_reminders").insert({
    owner_id: me.userId, title: "Coggins reminder", channel: "push", status: "queued",
  });
  if (error) return;
  revalidatePath("/today/sheet");
}
