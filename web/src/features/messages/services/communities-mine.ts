import "server-only";
import { call } from "./call";
import type { CommunityRow } from "./community-home";

// Communities I started or that hold a group I'm in (horsegpt.communities_mine).
export async function communitiesMine(): Promise<CommunityRow[] | null> {
  const r = await call<CommunityRow[]>("communities_mine", {});
  return r.ok ? r.data : null;
}
