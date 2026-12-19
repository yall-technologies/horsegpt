"use server";
import { getMe } from "@core/supabase/server";
import { resolveMemberRef } from "./handles";
import { getMemberProfile, getRelation } from "../feed/social-data";
import { messageBlockedReason } from "../domain/social-core";

export type Peek = { userId: string; name: string; place: string | null; following: boolean; canMessage: boolean; self: boolean } | null;

// SO-14: the small card a tapped @name opens. Reads the same member_profile as the page (field picks apply).
export async function peekMember(handle: string): Promise<Peek> {
  const me = await getMe();
  if (!me) return null;
  const userId = await resolveMemberRef(handle.replace(/^@/, ""));
  if (!userId) return null;
  const [prof, rel] = await Promise.all([getMemberProfile(userId), me.userId === userId ? null : getRelation(userId)]);
  const p = prof.rows[0];
  if (!p) return null;
  return {
    userId, name: p.display_name, place: [p.city, p.residence_state].filter(Boolean).join(", ") || null,
    following: Boolean(rel?.i_follow), canMessage: rel ? !messageBlockedReason(rel.can_message, p.display_name) : false, self: me.userId === userId,
  };
}
