import "server-only";
import { call } from "./call";

// What a group chat invite link opens to (horsegpt.dm_invite_open): null when the link no longer works.
export type InviteView = { threadId: string; groupId: string; name: string; members: number; joinRule: string; inIt: boolean };

export async function inviteOpen(token: string): Promise<InviteView | null> {
  const r = await call<{ thread_id: string; group_id: string; name: string; members: number; join_rule: string; in_it: boolean }[]>("dm_invite_open", { p_token: token });
  const v = r.ok ? r.data[0] : undefined;
  return v ? { threadId: v.thread_id, groupId: v.group_id, name: v.name, members: v.members, joinRule: v.join_rule, inIt: v.in_it } : null;
}
