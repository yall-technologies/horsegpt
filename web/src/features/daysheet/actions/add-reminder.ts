"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const REMINDER_CHANNELS = new Set(["push", "sms", "email"]);

export async function addReminderAction(form: FormData) {
  const me = await getMe();
  if (!me) return;
  const title = String(form.get("title") ?? "").trim();
  const channel = String(form.get("channel") ?? "push").trim().toLowerCase();
  if (!title || !REMINDER_CHANNELS.has(channel)) return;
  const sb = await supabaseServer();
  const { error } = await sb.from("daysheet_staff_reminders").insert({
    owner_id: me.userId,
    title,
    channel,
    status: "queued",
  });
  if (error) return;
  revalidatePath("/today/sheet");
}
