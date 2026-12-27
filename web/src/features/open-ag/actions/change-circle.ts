"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, pick, say, type FormResult } from "@core/forms/read";

/** The one who runs a circle gets a new code, so the old one stops working, or closes the circle. */
export async function changeCircle(_: FormResult, f: FormData): Promise<FormResult> {
  const circle = id(f, "id"), what = pick(f, "what", ["new_code", "close"]);
  if (!circle || !what) return say(false, LOST);
  return after(await runDoor("ag_circle_change", { p_circle: circle, p_what: what }), what === "close" ? "This circle is closed." : "The old code doesn't work any more.", "/knowledge/open-ag", "/knowledge/open-ag/circles/[id]");
}
