import "server-only";
import { memberHandles } from "@/lib/data/handles";
import { ask } from "./call";

export type FriendAsk = { user_id: string; name: string; handle: string | null; by_me: boolean };
/** Friend requests that wait for an answer, mine and theirs. */
export async function friendAsks(): Promise<FriendAsk[]> {
  const r = await ask<Omit<FriendAsk, "handle">>("my_friend_asks"), handles = await memberHandles(r.rows.map((a) => a.user_id));
  return r.rows.map(({ user_id, name, by_me }) => ({ user_id, name, by_me, handle: handles.get(user_id) ?? null }));
}
