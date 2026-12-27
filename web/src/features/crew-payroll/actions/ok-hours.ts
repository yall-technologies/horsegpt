"use server";
import { getTz } from "@core/config/tz";
import { after, runDoor } from "@core/data/rows";
import { isUuid, say, type FormResult } from "@core/forms/read";
import { LIST } from "../config/limits";

/** Says yes to the clocked hours that were ticked. Each becomes hours to pay. */
export async function okHours(_: FormResult, f: FormData): Promise<FormResult> {
  const entries = f.getAll("entry").filter(isUuid).slice(0, LIST.hours);
  if (!entries.length) return say(false, "Tick the hours you say yes to.");
  const r = await runDoor<number>("crew_hours_ok", { p_entries: entries, p_tz: await getTz() });
  if (r.ok && Number(r.id) === 0) return say(false, "None of those could be added. Refresh the page and look at them again.");
  return after(r, "Those hours are ready to pay.", "/crew/hours", "/crew", "/crew/pay-run");
}
