"use server";
import { revalidatePath } from "next/cache";
import { siteUrl } from "@core/email/send";
import { supabaseServer } from "@core/supabase/server";
import { inviteErrorText } from "../domain/invite-errors";
import type { InviteRow, InviteState } from "../domain/types";

/** Makes a fresh link for the same person when the old one ran out or was turned off. */
export async function renewInvite(_: InviteState, form: FormData): Promise<InviteState> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("invite_resend", { p_id: String(form.get("id") ?? "") });
  const made = (data as { id: string; code: string }[] | null)?.[0];
  if (error || !made) return { error: inviteErrorText(error?.message ?? "", "email") };
  const { data: mine } = await sb.rpc("my_invites");
  const who = ((mine ?? []) as InviteRow[]).find((i) => i.id === made.id)?.email ?? undefined;
  revalidatePath("/invite");
  return { link: `${await siteUrl()}/join/${made.code}`, id: made.id, email: who, phone: Boolean(who && !who.includes("@")) };
}
