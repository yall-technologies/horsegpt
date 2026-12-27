"use server";
import { after, runDoor } from "@core/data/rows";
import { cents, id, LOST, say, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Adds money to one person's pay or takes some off, with the reason they will read. */
export async function adjustLine(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), add = cents(f, "add"), off = cents(f, "off");
  if (!row) return say(false, LOST);
  if (typedButBad(f, "add", add) || typedButBad(f, "off", off)) return say(false, "Type the money as a number.");
  const r = await runDoor("crew_run_adjust", { p_line: row, p_add: add ?? 0, p_add_why: words(f, "add_why", FIELD.why), p_off: off ?? 0, p_off_why: words(f, "off_why", FIELD.why) }, [
    [/HG_WHY/, "Type what it's for. The worker reads it."], [/HG_APPROVED/, "Open the pay run again to change it."],
  ]);
  return after(r, "Saved.", "/crew/pay-run");
}
