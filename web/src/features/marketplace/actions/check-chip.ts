"use server";
import { supabaseServer } from "@core/supabase/server";
import type { ActionResult } from "@/components/community/action-form";

const SAID: Record<string, ActionResult> = {
  match: { ok: true, message: "It matches. This is the horse in the ad." },
  other: { ok: false, message: "This chip belongs to a different horse on HorseGPT. Don't pay until the seller explains it." },
  no_match: { ok: false, message: "That isn't the chip on file for this ad. Read it again, and if it still doesn't match, don't pay." },
};

/** Compares the chip a buyer read with the one on file for the ad. */
export async function checkChipAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const { data, error } = await (await supabaseServer()).rpc("listing_chip_check", { p_listing: String(f.get("listing") ?? ""), p_chip: String(f.get("chip") ?? "") });
  if (error) return { ok: false, message: error.message.includes("HG_BAD_CHIP") ? "Type the whole number from the reader. Horse chips are usually 15 digits." : "The check didn't run. Try again." };
  return SAID[String(data)] ?? { ok: false, message: "The check didn't run. Try again." };
}
