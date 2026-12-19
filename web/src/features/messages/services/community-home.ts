import "server-only";
import { call } from "./call";

// A Community home (horsegpt.community_home): a club or circuit's groups and announcements page.
export type CommunityGroup = { id: string; name: string; slug: string; join_rule: string; in_it: boolean; members: number };
export type CommunityHome = { id: string; name: string; about: string | null; mine: boolean; page: { id: string; name: string } | null; groups: CommunityGroup[] };
export type CommunityRow = { id: string; name: string; groups: number; mine: boolean };

export async function communityHome(id: string): Promise<CommunityHome | null> {
  const r = await call<CommunityHome | null>("community_home", { p_community: id });
  return r.ok ? r.data : null;
}
