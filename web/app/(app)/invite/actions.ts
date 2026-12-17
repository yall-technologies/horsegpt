"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { sendInviteEmail, siteUrl } from "@/lib/email/send";
import { normalizePhone } from "@/lib/auth/phone";

// email = who the invite is for (an email address, or an E.164 number when phone is set).
export type InviteState = { error?: string; link?: string; email?: string; phone?: boolean; id?: string; emailed?: boolean; emailFailed?: boolean };

const CHANNELS = ["copy", "text", "email", "qr", "other"];

export async function makeInvite(_: InviteState, form: FormData): Promise<InviteState> {
  const typed = String(form.get("email") ?? "").trim();
  const email = typed;
  const label = String(form.get("label") ?? "").trim().slice(0, 60);
  const channel = CHANNELS.includes(String(form.get("channel"))) ? String(form.get("channel")) : "copy";
  // One box takes a cell number or an email (numbers only with PHONE_SIGNIN=1).
  if (process.env.PHONE_SIGNIN === "1" && typed && !typed.includes("@")) return makePhoneInvite(typed, label);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Type the email address of the person you're inviting." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("create_invite", { p_email: email, p_label: label || null, p_channel: channel });
  if (error) {
    if (error.message.includes("HG_ALREADY_MEMBER")) return { error: "That email already has an account." };
    if (error.message.includes("HG_INVITE_LIMIT")) return { error: "You've made 25 invites today. You can make more tomorrow." };
    return { error: "The invite link wasn't made. Try again." };
  }
  const row = (data as { id: string; code: string }[])[0];
  const link = `${await siteUrl()}/join/${row.code}`;
  const to = email.toLowerCase();
  // "Email it for me": HorseGPT sends the invite from updates.horsegpt.com. The 25-a-day invite limit caps this too.
  let emailed = false;
  let emailFailed = false;
  if (form.get("send_email") === "on") {
    const sent = await sendInviteEmail(to, link, row.id);
    emailed = sent.ok;
    emailFailed = !sent.ok;
    if (sent.ok) await sb.rpc("mark_invite_sent", { p_id: row.id, p_channel: "email" });
  }
  revalidatePath("/invite");
  return { link, email: to, id: row.id, emailed, emailFailed };
}

async function makePhoneInvite(typed: string, label: string): Promise<InviteState> {
  const n = normalizePhone(typed);
  if (!n.ok) return { error: `${n.error} For a number outside the US and Canada, start with + and the country code.` };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("create_phone_invite", { p_phone: n.e164, p_label: label || null, p_channel: "text" });
  if (error) {
    if (error.message.includes("HG_BAD_PHONE")) return { error: "That doesn't look like a cell number. Check it and try again." };
    if (error.message.includes("HG_ALREADY_MEMBER")) return { error: "That number already has an account." };
    if (error.message.includes("HG_INVITE_LIMIT")) return { error: "You've made 25 invites today. You can make more tomorrow." };
    return { error: "The invite link wasn't made. Try again." };
  }
  const row = (data as { id: string; code: string }[])[0];
  revalidatePath("/invite");
  return { link: `${await siteUrl()}/join/${row.code}`, email: n.e164, phone: true, id: row.id };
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
