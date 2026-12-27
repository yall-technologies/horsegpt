"use server";
import { after, runDoor } from "@core/data/rows";
import { day, id, LOST, pick, say, words, type FormResult } from "@core/forms/read";
import { FIELD, YOUTH_SEND } from "../config/limits";

const SAID = { sent: "Sent. They can read it under My own work.", draft: "You can change it again.", agreed: "Written down as signed.", ended: "It's ended." } as const;
const TO = ["sent", "draft", "agreed", "ended"] as const;
/** Sends an agreement, takes it back to change it, writes down that it was signed on paper, or ends it. */
export async function markAgreement(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), to = pick(f, "to", TO);
  if (!row || !to) return say(false, LOST);
  const r = await runDoor("crew_agreement_mark", { p_id: row, p_to: to, p_name: words(f, "name", FIELD.name), p_on: day(f, "on") }, [
    [/HG_NO_ACCOUNT/, "They have no account here. Print this page, have them sign it, then write down who signed."], [/HG_WHO/, "Type who signed it and the day they signed."],
    [/HG_DM_NOT_ALLOWED/, `${YOUTH_SEND} Or print this page and have a parent sign it on paper.`], [/HG_BLOCKED/, "You can't send it to them here. Print this page and have it signed on paper."],
    [/HG_PARENT_NAME/, "They are under 18. Type the parent's name in the agreement first."], [/HG_STALE/, "That agreement already changed. Refresh the page."],
  ]);
  return after(r, SAID[to], "/crew/people/[id]", "/crew/mine");
}
