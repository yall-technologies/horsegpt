"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export type InviteState = { error?: string; link?: string; email?: string; id?: string };

const CHANNELS = ["copy", "text", "email", "qr", "other"];

export async function makeInvite(_: InviteState, form: FormData): Promise<InviteState> {
  const email = String(form.get("email") ?? "").trim();
  const label = String(form.get("label") ?? "").trim().slice(0, 60);
  const channel = CHANNELS.includes(String(form.get("channel"))) ? String(form.get("channel")) : "copy";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Type the email address of the person you're inviting." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("create_invite", { p_email: email, p_label: label || null, p_channel: channel });
  if (error) {
    if (error.message.includes("HG_ALREADY_MEMBER")) return { error: "That email already has an account." };
    if (error.message.includes("HG_INVITE_LIMIT")) return { error: "You've made 25 invites today. You can make more tomorrow." };
    return { error: "The invite link wasn't made. Try again." };
  }
  const row = (data as { id: string; code: string }[])[0];
  const base = process.env.NEXT_PUBLIC_SITE_URL || "";
  revalidatePath("/invite");
  return { link: `${base}/join/${row.code}`, email: email.toLowerCase(), id: row.id };
}

export async function markSent(id: string, channel: string) {
  const sb = await supabaseServer();
  await sb.rpc("mark_invite_sent", { p_id: id, p_channel: CHANNELS.includes(channel) ? channel : "other" });
  revalidatePath("/invite");
}

export async function revokeInvite(form: FormData) {
  const sb = await supabaseServer();
  await sb.rpc("revoke_invite", { p_id: String(form.get("id") ?? "") });
  revalidatePath("/invite");
  revalidatePath("/admin/invites");
}
