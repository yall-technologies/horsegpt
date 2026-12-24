"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

const REMINDER_CHANNELS = new Set(["push", "sms", "email"]);

export type AddReminderResult = { ok: boolean; error?: string };

export async function addReminderAction(form: FormData): Promise<AddReminderResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const title = String(form.get("title") ?? "").trim();
  const channel = String(form.get("channel") ?? "push").trim().toLowerCase();
  if (!title || !REMINDER_CHANNELS.has(channel)) {
    return { ok: false, error: "Enter a reminder title and choose a valid channel." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("daysheet_staff_reminders").insert({
    owner_id: me.userId,
    title,
    channel,
    status: "queued",
  });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/today/sheet");
  return { ok: true };
}
