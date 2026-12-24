import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { memberHandles } from "./handles";
import { loadRows, type Loaded } from "@core/data/safe";
import { CLOSE_SPELLINGS, SHORTEST_GUESS, withSpelling } from "@/lib/spelling-core";
import { memberSpelling } from "./spelling";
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
export async function getFollowing(targetId: string, kind: "profile" | "event" = "profile"): Promise<{ following: boolean; open: boolean }> {
  const me = await getMe();
  if (!me) return { following: false, open: false };
  const sb = await supabaseServer();
  const res = await loadRows<{ id: string }>(sb.from("follows").select("id").eq("follower", me.userId).eq("target_kind", kind).eq("target_id", targetId).limit(1));
  return { following: res.rows.length > 0, open: res.state === "ok" };
}

// Follower count of a farm, business or event page (public follows only). null = not switched on / not visible.
export async function getPageFollowCount(profileId: string): Promise<number | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("profile_follow_count", { p_profile: profileId });
  return error || data == null ? null : Number(data);
}

export type PageFollower = { user_id: string; name: string | null; handle: string | null; followed_at: string };
export async function listPageFollowers(profileId: string): Promise<Loaded<PageFollower>> {
  const sb = await supabaseServer();
  const r = await loadRows<PageFollower & { member_no?: unknown }>(sb.rpc("profile_followers", { p_profile: profileId, p_limit: 200 }));
  const h = await memberHandles(r.rows.map((x) => x.user_id));
  return { ...r, rows: r.rows.map(({ member_no: _n, ...x }) => ({ ...x, handle: h.get(x.user_id) ?? null })) };
}

// Find people: members and pages by name, for the /people search.
export type FoundMember = { user_id: string; handle: string | null; display_name: string; city: string | null; residence_state: string | null };
export type FoundPage = { id: string; kind: string; slug: string; name: string; city: string | null; state: string | null };
export async function findPeople(term: string, near = false): Promise<{ members: Loaded<FoundMember>; pages: Loaded<FoundPage> }> {
  const sb = await supabaseServer();
  const [members, pages] = await Promise.all([
    findMembers(term, sb, near),
    loadRows<FoundPage>(sb.rpc("page_search", { p_q: term, p_kinds: null, p_state: null, p_limit: 20 })),
  ]);
  return { members, pages };
}

/** The /people search: when nobody has the typed name, members and pages with a close spelling. */
export async function findPeopleSpelled(term: string) {
  const none = (r: Awaited<ReturnType<typeof findPeople>>) => r.members.rows.length + r.pages.rows.length === 0;
  const { found, spelling } = await withSpelling(term, findPeople, none, (q) => memberSpelling(q, ["page"]));
  if (!none(found) || term.length < SHORTEST_GUESS) return { found, spelling };
  const near = await findMembers(term, undefined, true);
  return near.rows.length ? { found: { ...found, members: near }, spelling: CLOSE_SPELLINGS } : { found, spelling: null };
}

/** Members only (people pickers such as the coach search): skips the public-pages search it never uses. */
export async function findMembers(term: string, client?: Awaited<ReturnType<typeof supabaseServer>>, near = false): Promise<Loaded<FoundMember>> {
  const sb = client ?? (await supabaseServer());
  return (
    // near: names spelled close to the typed words, as the same member cards.
    // member_search_handles also matches @handles (and names test accounts in full); member_search (names only) is the fallback.
    loadRows<FoundMember & { member_no?: unknown }>(sb.rpc(near ? "member_search_near" : "member_search_handles", { p_q: term, p_limit: 20 }))
      .then((m) => (m.state === "missing" ? loadRows<FoundMember & { member_no?: unknown }>(sb.rpc("member_search", { p_q: term, p_limit: 20 })) : m))
      .then(async (m) => {
      const h = await memberHandles(m.rows.map((x) => x.user_id));
      return { ...m, rows: m.rows.map(({ member_no: _n, ...x }) => {
        const r = x as FoundMember & { public_handle?: string | null; full_name?: string | null; photo_path?: unknown; roles?: unknown; is_test?: unknown };
        return { user_id: r.user_id, display_name: r.full_name ? `${r.full_name} (test account)` : r.display_name, city: r.city, residence_state: r.residence_state,
          handle: h.get(r.user_id) ?? r.public_handle ?? null };
      }) } as Loaded<FoundMember>;
    })
  );
}
