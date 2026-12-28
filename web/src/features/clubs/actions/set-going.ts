"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { GOING } from "../domain/kinds";
import { CLUB_WORDS } from "../domain/words";

export async function setGoing(_: DeskResult, f: FormData): Promise<DeskResult> {
  const meeting = id(f, "meeting"), rider = id(f, "rider"), going = text(f, "going");
  if (!meeting || !rider || !GOING.some((g) => g.code === going)) return STALE;
  return told(await send("club_going", { p_meeting: meeting, p_rider: rider, p_going: going }, CLUB_WORDS), "Saved.", "/clubs");
}
