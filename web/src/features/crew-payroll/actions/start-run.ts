"use server";
import { after, runDoor } from "@core/data/rows";
import { day, id, say, type FormResult } from "@core/forms/read";

/** Starts a pay run: everybody with unpaid work through the last day, overtime added. */
export async function startRun(_: FormResult, f: FormData): Promise<FormResult> {
  const from = day(f, "from_on"), through = day(f, "through_on");
  if (!from || !through) return say(false, "Pick the first and the last day.");
  const r = await runDoor<string>("crew_run_start", { p_barn: id(f, "barn_id"), p_from: from, p_through: through }, [
    [/HG_NOTHING/, "Nobody has unpaid work through that day. Say yes to hours first, or type work in."], [/HG_OPEN_RUN/, "Finish or delete the pay run you already started."], [/HG_BAD_DATES/, "The last day comes after the first, within a year."],
  ]);
  return after(r, "The pay run is ready to look at.", "/crew/pay-run", "/crew");
}
