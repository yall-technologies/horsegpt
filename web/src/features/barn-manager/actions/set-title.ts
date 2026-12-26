"use server";
import { rolePreset } from "@/lib/barn-team";
import { barnTeam, updateMember } from "@/lib/data/barn-team";
import { send } from "../data/call";
import { listOf } from "../data/options";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

const STALE: Told = { ok: false, message: "Reload the page and try again." };
const titleOf = async (key: string) => (await listOf("titles")).find((t) => t.key === key);

/** Puts a member on the team with a job title. The title decides what they can see and do to start with. */
export async function addMember(barn: string, user: string, titleKey: string): Promise<Told> {
  const title = await titleOf(titleKey);
  if (!isId(barn) || !isId(user) || !title) return STALE;
  const role = title.extra || "staff", may = rolePreset(role);
  return told(await send("barn_member_add", (sb) => sb.rpc("barn_member_add", {
    p_barn: barn, p_user: user, p_role: role, p_title: titleKey, p_can_edit: may.edit, p_can_see_health: may.health, p_can_see_money: may.money, p_health_areas: may.healthAreas,
  })), `Added to the team as ${title.label}.`);
}
/** Changes somebody's job title. When the new title is another role, what they can see follows it. */
export async function setTitle(barn: string, user: string, titleKey: string): Promise<Told> {
  const title = await titleOf(titleKey);
  if (!isId(barn) || !isId(user) || !title) return STALE;
  const member = (await barnTeam(barn)).rows.find((m) => m.user_id === user), role = title.extra || "staff";
  if (!member?.member_id) return STALE;
  if (member.role !== role) {
    const may = rolePreset(role);
    const r = await updateMember(member.member_id, { role, canSeeHealth: may.health, healthAreas: may.healthAreas, canEdit: may.edit, canSeeMoney: may.money });
    if (!r.ok) return { ok: false, message: r.error };
  }
  return told(await send("barn_member_cards", (sb) => sb.from("barn_member_cards").upsert({ barn_id: barn, user_id: user, title_key: titleKey }, { onConflict: "barn_id,user_id" })), `${member.display_name} is now ${title.label}.`);
}
