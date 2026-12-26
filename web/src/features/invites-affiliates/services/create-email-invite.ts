import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { sendInviteEmail, siteUrl } from "@core/email/send";
import type { InviteChannel } from "../config/invites";
import { inviteErrorText } from "../domain/invite-errors";
import type { TeamRole } from "../domain/invite-program";
import type { InviteState } from "../domain/types";

const EMAIL_RX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Make a one-time link locked to one email; with sendEmail, HorseGPT emails it (the 25-a-day limit caps this too). */
export async function createEmailInvite(email: string, label: string, channel: InviteChannel, sendEmail: boolean, team: { page: string; role: TeamRole } | null = null): Promise<InviteState> {
  if (!EMAIL_RX.test(email)) return { error: "Type the email address of the person you're inviting." };
  const sb = await supabaseServer();
  const { data, error } = await (team
    ? sb.rpc("create_team_invite", { p_profile: team.page, p_email: email, p_role: team.role, p_channel: channel })
    : sb.rpc("create_invite", { p_email: email, p_label: label || null, p_channel: channel }));
  if (error) return { error: inviteErrorText(error.message, "email") };
  const row = (data as { id: string; code: string }[] | null)?.[0];
  if (!row) return { error: inviteErrorText("", "email") };
  if (team && label) await sb.rpc("invite_set_label", { p_id: row.id, p_label: label });
  const link = `${await siteUrl()}/join/${row.code}`;
  const to = email.toLowerCase();
  if (!sendEmail) return { link, email: to, id: row.id, emailed: false, emailFailed: false };
  const sent = await sendInviteEmail(to, link, row.id);
  if (sent.ok) await sb.rpc("mark_invite_sent", { p_id: row.id, p_channel: "email" });
  return { link, email: to, id: row.id, emailed: sent.ok, emailFailed: !sent.ok };
}
