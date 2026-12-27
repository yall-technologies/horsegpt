"use server";
import { after, runDoor } from "@core/data/rows";
import { day, id, LOST, pick, say, type FormResult } from "@core/forms/read";
import { keysOf, PAID_HOW } from "../config/limits";

const TO = ["refresh", "approved", "draft", "delete", "paid"] as const;
const SAID = { refresh: "Worked out again from the hours as they are now.", approved: "Approved. Pay them, then come back and mark it paid.", draft: "It's open again.", delete: "The pay run is deleted. The hours are still there.", paid: "Marked paid, and written in Money." } as const;
/** Works a pay run out again, approves it, opens it again, deletes it, or writes down that it was paid. It never moves money. */
export async function markRun(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), to = pick(f, "to", TO), on = day(f, "paid_on"), how = pick(f, "paid_how", keysOf(PAID_HOW));
  if (!row || !to) return say(false, LOST);
  if (to === "paid" && (!on || !how)) return say(false, "Pick the day you paid and how.");
  const r = await runDoor("crew_run_mark", { p_run: row, p_to: to, p_paid_on: to === "paid" ? on : null, p_paid_how: to === "paid" ? how : null }, [
    [/HG_CHANGED/, to === "approved" ? "Somebody's hours changed since. Press Work it out again, then look once more." : "Somebody's hours changed since. Open the pay run again, then look once more."],
    [/HG_SETUP/, "Pick your state and the kind of work first, so overtime can be worked out."], [/HG_NOTHING_LEFT/, "Somebody on this run would get nothing. Take off less."], [/HG_NOTHING/, "There is nobody to pay on this run."],
    [/HG_STALE/, "That pay run already changed. Refresh the page."], [/HG_BOOKS_CLOSED/, "That month is closed in Money. Pick another day, or open the month again."],
  ]);
  return after(r, SAID[to], "/crew/pay-run", "/crew", "/crew/mine", "/money/crew");
}
