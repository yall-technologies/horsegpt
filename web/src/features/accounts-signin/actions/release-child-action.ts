"use server";
import { revalidatePath } from "next/cache";
import { sendInviteEmail, siteUrl } from "@core/email/send";
import { supabaseServer } from "@core/supabase/server";
import { said } from "../domain/parent-data-shared";
import type { ChildState } from "./add-child-action";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** From 13, a parent can send their child an invite to run their own account. Nothing moves until the child joins with it. */
export async function releaseChildAction(_: ChildState, f: FormData): Promise<ChildState> {
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Type your child's email address." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("guardian_release_child", { p_child: String(f.get("child") ?? ""), p_email: email });
  const made = (data as { id: string; code: string }[] | null)?.[0];
  if (error || !made) return { error: said(error, "The invite wasn't made. Try again.") };
  const link = `${await siteUrl()}/join/${made.code}`;
  const sent = await sendInviteEmail(email, link, made.id);
  if (sent.ok) await sb.rpc("mark_invite_sent", { p_id: made.id, p_channel: "email" });
  revalidatePath("/parent/kids");
  return { done: sent.ok ? `Invite emailed to ${email}.` : `The email didn't send. Give them this link: ${link}` };
}
