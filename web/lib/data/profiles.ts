import "server-only";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { loadRows, type Loaded } from "./safe";
import type { PersonRow } from "@/components/people/people-list";

// Backend (20261216140000_horsegpt_profiles_social.sql):
//   horsegpt.team_list(p_profile uuid) -> table (user_id, member_no, display_name, role, status, created_at)
//   horsegpt.follows (follower default auth.uid(), target_kind 'member'|'profile'|'animal'|'event', target_id)

// The people on a page's team (owner, admins, staff...). Pending members show as "Waiting for approval".
export async function getProfilePeople(profileId: string): Promise<Loaded<PersonRow>> {
  const sb = await supabaseServer();
  const res = await loadRows<{ user_id: string; display_name: string | null; role: string; status: string }>(sb.rpc("team_list", { p_profile: profileId }));
  return { ...res, rows: res.rows.map((r) => ({ id: r.user_id, name: r.display_name ?? "Member", kind: null, roles: [r.role], slug: null, confirmed: r.status === "active" })) };
}

// Am I following this page?
export async function getFollowing(profileId: string): Promise<{ following: boolean; open: boolean }> {
  const me = await getMe();
  if (!me) return { following: false, open: false };
  const sb = await supabaseServer();
  const res = await loadRows<{ id: string }>(sb.from("follows").select("id").eq("follower", me.userId).eq("target_kind", "profile").eq("target_id", profileId).limit(1));
  return { following: res.rows.length > 0, open: res.state === "ok" };
}
