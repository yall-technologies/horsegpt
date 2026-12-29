"use server";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { barnOn, OFF_NOTE } from "../data/barn-on";
import { TURNOUT_DONE, isStep, turnoutTick, type TurnoutStep } from "../data/turnout-tick";
import { told, type Told } from "../data/words";

/** Marks today's turnout for one group: out, in, kept in with a reason, or start over. */
export async function tickTurnout(barn: string, group: string, step: TurnoutStep, why = ""): Promise<Told> {
  if (!isStep(step)) return { ok: false, message: "Reload the page and try again." };
  if (!(await barnOn())) return { ok: false, message: OFF_NOTE };
  return told(await turnoutTick(barn, group, step, why, { day: todayIn(await getTz()), at: new Date().toISOString() }), TURNOUT_DONE[step]);
}
