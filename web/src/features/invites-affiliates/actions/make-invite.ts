"use server";
import { revalidatePath } from "next/cache";
import { INVITE_LABEL_MAX, phoneInvitesOn, toChannel } from "../config/invites";
import type { InviteState } from "../domain/types";
import { createEmailInvite } from "../services/create-email-invite";
import { createPhoneInvite } from "../services/create-phone-invite";

/** Form action for "Make invite link". One box takes a cell number or an email (numbers only with PHONE_SIGNIN=1). */
export async function makeInvite(_: InviteState, form: FormData): Promise<InviteState> {
  const typed = String(form.get("email") ?? "").trim();
  const label = String(form.get("label") ?? "").trim().slice(0, INVITE_LABEL_MAX);
  const result = phoneInvitesOn() && typed && !typed.includes("@")
    ? await createPhoneInvite(typed, label)
    : await createEmailInvite(typed, label, toChannel(form.get("channel")), form.get("send_email") === "on");
  if (!result.error) revalidatePath("/invite");
  return result;
}
