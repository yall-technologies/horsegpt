"use server";
import { send, told } from "@core/desk/call";
import { id, isId, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { ADULT } from "../domain/kinds";
import { CLUB_WORDS } from "../domain/words";

/** Gives an office to a rider or to a grown-up in the group, or takes one away. "member:" marks the grown-ups. */
export async function setOfficer(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), drop = id(f, "drop");
  if (!group) return STALE;
  if (drop) return told(await send("club_officer_set", { p_group: group, p_title: "", p_drop: drop }, CLUB_WORDS), "Removed.", "/clubs");
  const title = text(f, "title"), who = text(f, "who"), rider = id(f, "who"), adult = who.replace(ADULT, "");
  if (title.length < 2) return wrong("Type the office, like President.");
  const member = who.startsWith(ADULT) && isId(adult) ? adult : null;
  if (!rider && !member) return wrong("Pick who holds it.");
  return told(await send("club_officer_set", { p_group: group, p_title: title, p_rider: rider, p_member: member }, CLUB_WORDS), "Saved.", "/clubs");
}
