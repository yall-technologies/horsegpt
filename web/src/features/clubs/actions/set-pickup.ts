"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

/** Adds someone who may pick the rider up, or takes one off. */
export async function setPickup(_: DeskResult, f: FormData): Promise<DeskResult> {
  const rider = id(f, "rider"), drop = id(f, "drop"), name = text(f, "name");
  if (!rider) return STALE;
  if (!drop && name.length < 2) return wrong("Type their name.");
  const args = { p_rider: rider, p_name: name, p_relation: maybe(f, "relation"), p_phone: maybe(f, "phone"), p_drop: drop };
  return told(await send("club_pickup_set", args, CLUB_WORDS), drop ? "Taken off." : "Added.", "/clubs");
}
