import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { siteUrl } from "@core/email/send";
import { DEFAULT_COUNTRY, normalizePhone } from "@features/accounts-signin";
import { phoneCountries } from "@core/phone/live";
import { inviteErrorText } from "../domain/invite-errors";
import type { InviteState } from "../domain/types";

/** Make a one-time link locked to one cell number. HorseGPT never texts it; the member sends it from their phone. */
export async function createPhoneInvite(typed: string, label: string): Promise<InviteState> {
  const n = normalizePhone(typed, DEFAULT_COUNTRY, await phoneCountries());
  if (!n.ok) return { error: `${n.error} For a number outside the US and Canada, start with + and the country code.` };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("create_phone_invite", { p_phone: n.e164, p_label: label || null, p_channel: "text" });
  if (error) return { error: inviteErrorText(error.message, "phone") };
  const row = (data as { id: string; code: string }[] | null)?.[0];
  if (!row) return { error: inviteErrorText("", "phone") };
  return { link: `${await siteUrl()}/join/${row.code}`, email: n.e164, phone: true, id: row.id };
}
