import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// Rule 2.79 (SO-07 to SO-09): following a page shares the follower's name, phone and email with its owner,
// opt-in and opt-out. Texting is its own opt-in. Do-not-contact (contact_optouts) wins everywhere.
export type FollowContact = { share: boolean; text: boolean };
export type FollowerContact = { user_id: string; name: string | null; phone: string | null; email: string | null; text_ok: boolean; followed_at: string };
export type FollowedPage = { page_id: string; page_name: string; page_slug: string | null; share_contact: boolean; text_opt_in: boolean; since: string };

export async function myFollowContact(profileId: string): Promise<FollowContact | null> {
  const sb = await supabaseServer();
  const r = await loadRows<{ share_contact: boolean; text_opt_in: boolean }>(
    sb.from("follows").select("share_contact,text_opt_in").eq("target_kind", "profile").eq("target_id", profileId).limit(1));
  const row = r.rows[0];
  return row ? { share: Boolean(row.share_contact), text: Boolean(row.text_opt_in) } : null;
}

export async function saveFollowContact(profileId: string, c: FollowContact): Promise<{ ok: boolean; missing?: boolean }> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("follow_contact_set", { p_profile: profileId, p_share: c.share, p_text: c.text });
  return error ? { ok: false, missing: isMissing(error) } : { ok: true };
}

export async function followerContacts(profileId: string): Promise<Loaded<FollowerContact>> {
  const sb = await supabaseServer();
  return loadRows<FollowerContact>(sb.rpc("follower_contacts", { p_profile: profileId }));
}

// Export is logged (audit 'social.follower_export') and refused when Admin turns social_follower_export off.
export async function followerExport(profileId: string): Promise<Loaded<FollowerContact>> {
  const sb = await supabaseServer();
  return loadRows<FollowerContact>(sb.rpc("follower_export", { p_profile: profileId }));
}

export async function myFollowedPages(): Promise<Loaded<FollowedPage>> {
  const sb = await supabaseServer();
  return loadRows<FollowedPage>(sb.rpc("who_has_me_follows"));
}
