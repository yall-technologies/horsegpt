"use server";
import { redirect } from "next/navigation";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

/** "back" is the club to return to when the rider's own screen is about to disappear. */
export async function setRider(_: DeskResult, f: FormData): Promise<DeskResult> {
  const rider = id(f, "rider"), to = text(f, "to"), back = id(f, "back");
  if (!rider || (to !== "in" && to !== "left")) return STALE;
  const said = told(await send("club_rider_set", { p_rider: rider, p_status: to }, CLUB_WORDS), to === "in" ? "They're in." : "Taken off the list.", "/clubs");
  if (said?.ok && back) redirect(`/clubs/${back}/riders`);
  return said;
}
