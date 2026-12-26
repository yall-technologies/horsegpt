"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

/** "self" joins me as a rider; anything else must be one of my children. */
export async function joinClub(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), child = text(f, "who") === "self" ? null : id(f, "who");
  if (!group || (text(f, "who") !== "self" && !child)) return STALE;
  const args = { p_group: group, p_child: child, p_school: maybe(f, "school"), p_grade: maybe(f, "grade") };
  return told(await send("club_rider_join", args, CLUB_WORDS), "Sent. A leader says yes before the rider is on the list.", "/clubs");
}
