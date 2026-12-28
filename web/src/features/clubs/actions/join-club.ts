"use server";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

/** "self" joins me as a rider; anything else must be one of my children. */
export async function joinClub(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), child = text(f, "who") === "self" ? null : id(f, "who");
  if (!group || (text(f, "who") !== "self" && !child)) return STALE;
  const args = { p_group: group, p_child: child, p_school: maybe(f, "school"), p_grade: maybe(f, "grade") };
  const r = await send<string>("club_rider_join", args, CLUB_WORDS), { sb } = await db();
  const now = r.ok ? (await loadRows<{ status: string }>(sb.from("club_riders").select("status").eq("id", r.data))).rows[0]?.status : null;
  return told(r, now === "in" ? "Saved. The rider is on the list." : "Sent. A leader says yes before the rider is on the list.", "/clubs");
}
