"use server";
import { barnTeam, updateMember } from "@/lib/data/barn-team";
import { send } from "../data/call";
import { titleOf } from "../data/titles";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

const STALE: Told = { ok: false, message: "Reload the page and try again." };

/** Changes somebody's job title. When the new title is another role, what they can see follows it. */
export async function setTitle(barn: string, user: string, titleKey: string): Promise<Told> {
  const title = await titleOf(titleKey);
  if (!isId(barn) || !isId(user) || !title) return STALE;
  const member = (await barnTeam(barn)).rows.find((m) => m.user_id === user);
  const { role, may } = title;
  if (!member?.member_id) return STALE;
  if (member.role !== role) {
    const r = await updateMember(member.member_id, { role, canSeeHealth: may.health, healthAreas: may.healthAreas, canEdit: may.edit, canSeeMoney: may.money });
    if (!r.ok) return { ok: false, message: r.error };
  }
  return told(await send("barn_member_cards", (sb) => sb.from("barn_member_cards").upsert({ barn_id: barn, user_id: user, title_key: titleKey }, { onConflict: "barn_id,user_id" })), `${member.display_name} is now ${title.label}.`);
}
