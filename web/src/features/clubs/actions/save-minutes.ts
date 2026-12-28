"use server";
import { send, told } from "@core/desk/call";
import { id, maybe } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function saveMinutes(_: DeskResult, f: FormData): Promise<DeskResult> {
  const meeting = id(f, "meeting");
  if (!meeting) return STALE;
  return told(await send("club_minutes_save", { p_meeting: meeting, p_minutes: maybe(f, "minutes") }, CLUB_WORDS), "Minutes saved.", "/clubs");
}
