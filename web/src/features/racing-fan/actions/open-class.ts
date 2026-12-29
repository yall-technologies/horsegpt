"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { RACE_NOT_LOADED, idIn, sorry } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

/** Open picks on a class at a show and go to it. If somebody already did, it's the same race. */
export async function openClass(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const cls = idIn(f, "class");
  if (!cls) return { ok: false, message: "That class isn't here any more." };
  const { sb } = await db();
  const { data, error } = await sb.rpc("race_open_class", { p_class: cls });
  if (error) return sorry("open class", error);
  if (typeof data !== "string") return RACE_NOT_LOADED;
  revalidatePath("/race-picks", "layout");
  redirect(`/race-picks/${data}`);
}
