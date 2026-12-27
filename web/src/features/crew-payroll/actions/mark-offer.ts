"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, pick, say, type FormResult } from "@core/forms/read";
import { YOUTH_SEND } from "../config/limits";

const TO = ["sent", "taken_back", "yes", "no"] as const;
const SAID = { sent: "The offer is made.", taken_back: "The offer is taken back.", yes: "Written down: they said yes.", no: "Written down: they said no." } as const;
/** Sends an offer, takes it back, or writes down the answer of somebody without an account. */
export async function markOffer(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), to = pick(f, "to", TO);
  if (!row || !to) return say(false, LOST);
  const r = await runDoor("crew_offer_mark", { p_id: row, p_to: to }, [[/HG_THEIR_ANSWER/, "Only they can answer this offer."], [/HG_BLOCKED/, "You can't send them an offer here."],
    [/HG_DM_NOT_ALLOWED/, `${YOUTH_SEND} Or talk to a parent, then add them to your crew yourself.`], [/HG_STALE/, "That offer already changed. Refresh the page."]]);
  return after(r, SAID[to], "/crew/hiring", "/crew/hiring/[id]", "/crew/mine");
}
