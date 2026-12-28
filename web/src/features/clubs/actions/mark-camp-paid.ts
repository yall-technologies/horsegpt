"use server";
import { getTz } from "@core/config/tz";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { todayIn } from "@/lib/care-dates";
import { CLUB_WORDS } from "../domain/words";

export async function markCampPaid(_: DeskResult, f: FormData): Promise<DeskResult> {
  const camp = id(f, "camp"), rider = id(f, "rider"), paid = text(f, "paid") === "yes";
  if (!camp || !rider) return STALE;
  const args = { p_camp: camp, p_rider: rider, p_paid: paid ? todayIn(await getTz()) : null };
  return told(await send("club_camp_mark", args, CLUB_WORDS), paid ? "Marked paid." : "Marked not paid.", "/clubs");
}
