"use server";
import { send, told } from "@core/desk/call";
import { id, isId, list } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function saveCame(_: DeskResult, f: FormData): Promise<DeskResult> {
  const meeting = id(f, "meeting");
  if (!meeting) return STALE;
  return told(await send("club_came", { p_meeting: meeting, p_riders: list(f, "came").filter(isId) }, CLUB_WORDS), "Saved who came.", "/clubs");
}
