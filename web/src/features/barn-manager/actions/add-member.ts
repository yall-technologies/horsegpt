"use server";
import { send } from "../data/call";
import { titleOf } from "../data/titles";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

const STALE: Told = { ok: false, message: "Reload the page and try again." };

/** Puts a member on the team with a job title. The title decides what they can see and do to start with. */
export async function addMember(barn: string, user: string, titleKey: string): Promise<Told> {
  const title = await titleOf(titleKey);
  if (!isId(barn) || !isId(user) || !title) return STALE;
  const { role, may } = title;
  return told(await send("barn_member_add", (sb) => sb.rpc("barn_member_add", {
    p_barn: barn, p_user: user, p_role: role, p_title: titleKey, p_can_edit: may.edit, p_can_see_health: may.health, p_can_see_money: may.money, p_health_areas: may.healthAreas,
  })), `Added to the team as ${title.label}.`);
}
