import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { InvitePreview } from "../domain/types";

const BARE_2 = 2;

// Backend (20261216140000_horsegpt_profiles_social.sql, 20261216230000_horsegpt_screen_gaps.sql):
//   horsegpt.invite_preview(p_code text) -> table (status text, inviter_name text, note text, team_page text)
//   (anon may call it; every field but status is null unless the invite is usable). It does not return the email an invite is locked to.
//   horsegpt.invite_email_hint(p_code text) -> text: a masked hint ("j***@example.com", first letter and domain only) for a usable code that
//   is locked to an email, else null (rate limited, 30 per IP per 10 minutes). The sign-up page shows it; the email field stays open and the
//   database still refuses a different address.
// This public page shows only the inviting team page's name (team_page), never a private person's name,
// so inviter_name ("First L.") is not used.
// phoneHint: the last 2 digits of the number a phone invite was sent to (horsegpt.invite_phone_hint(p_code) -> text, or null).
// The full number is never sent to a signed-out page, so the number box stays open; the database checks the number again.
export async function getInvitePreview(code: string): Promise<InvitePreview> {
  const sb = await supabaseServer();
  const res = await loadRows<{ status: string | null; inviter_name: string | null; note: string | null; team_page: string | null }>(
    sb.rpc("invite_preview", { p_code: code }));
  const row = res.rows[0];
  const ok = row?.status === "ok";
  const hint = ok ? await loadRows<string>(sb.rpc("invite_email_hint", { p_code: code })) : null;
  const emailHint = typeof hint?.rows[0] === "string" ? hint.rows[0] : null;
  const ph = ok ? await loadRows<string>(sb.rpc("invite_phone_hint", { p_code: code })) : null;
  const raw = ph?.rows[0];
  const phoneHint = typeof raw === "string" && /^\d{2}$/.test(raw.trim().slice(-BARE_2)) ? raw.trim().slice(-BARE_2) : null;
  return { from: ok ? row?.team_page ?? null : null, emailHint, phoneHint };
}
