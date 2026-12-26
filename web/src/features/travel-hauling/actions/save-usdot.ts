"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import type { ActionResult } from "@/components/community/action-form";
import { usdotNumber } from "../domain/usdot-number";
import { checkHauler, type HaulerCheck } from "../services/check-hauler";

const SAID: Record<HaulerCheck, string> = {
  proven: "Checked. Your record now shows on your posts.",
  not_theirs: "We found the number, but the phone and email on the federal record aren't the ones you confirmed here, so it won't show on your posts yet.",
  none: "That number isn't on the federal list. Check the digits.",
  unreachable: "The federal list didn't answer. Try again in a few minutes.",
};

/** Looks up the member's USDOT number and saves the result. */
export async function saveUsdotAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in again." };
  const usdot = usdotNumber(String(f.get("usdot") ?? ""));
  if (!usdot) return { ok: false, message: "Type the USDOT number from the side of your truck, digits only." };
  const said = await checkHauler(me.userId, usdot);
  if (said === "proven") revalidatePath("/travel/haul");
  return { ok: said === "proven", message: SAID[said] };
}
