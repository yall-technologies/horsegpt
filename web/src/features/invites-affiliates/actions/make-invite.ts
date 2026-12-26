"use server";
import { revalidatePath } from "next/cache";
import { getSwitches } from "@core/switches/get-switches";
import { INVITE_LABEL_MAX, toChannel } from "../config/invites";
import type { InviteState } from "../domain/types";
import { createEmailInvite } from "../services/create-email-invite";
import { createPhoneInvite } from "../services/create-phone-invite";
import { isTeamRole } from "../domain/invite-program";

const teamOf = (form: FormData) => {
  const page = String(form.get("team_page") ?? "");
  const role = String(form.get("team_role") ?? "");
  return page && isTeamRole(role) ? { page, role } : null;
};

/** Form action for "Make invite link". One box takes a cell number or an email (numbers only when the Admin switch phone_signin is on). */
export async function makeInvite(_: InviteState, form: FormData): Promise<InviteState> {
  const typed = String(form.get("email") ?? "").trim();
  const label = String(form.get("label") ?? "").trim().slice(0, INVITE_LABEL_MAX);
  const result = typed && !typed.includes("@") && (await getSwitches()).phoneSignIn
    ? await createPhoneInvite(typed, label)
    : await createEmailInvite(typed, label, toChannel(form.get("channel")), form.get("send_email") === "on", teamOf(form));
  if (!result.error) revalidatePath("/invite");
  return result;
}
