import "server-only";
import { send } from "./call";

export type MembershipCard = { creator: string; name: string; monthly_cents: number; blurb: string | null; mine: boolean; paid: boolean; posts: number };
/** What a member charges each month, or nothing when they have no price or it is switched off. */
export async function membershipCard(creator: string): Promise<MembershipCard | null> {
  const r = await send<MembershipCard | null>("membership_card", { p_creator: creator });
  return r.ok ? r.data : null;
}
/** Whether I still have to join this member's monthly membership to be in a group of theirs that asks for it. */
export const needsToPay = async (owner: string) => !(await membershipCard(owner))?.paid;
