"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { db, savedError } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { NO_SIGNAL, str, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { getUnits } from "../data/units";
import { CHALLENGE_ABOUT_CHARS, CHALLENGE_TITLE_CHARS, challengeProblem, storedTarget, type Measure } from "../domain/challenges";

/** Makes a challenge and puts the maker in it. */
export async function addChallengeAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("challenges"))) return { ok: false, message: "Challenges are switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again to save." };
    const c = {
      title: str(f, "title", CHALLENGE_TITLE_CHARS), about: str(f, "about", CHALLENGE_ABOUT_CHARS), measure: str(f, "measure"),
      target: str(f, "target"), startsOn: str(f, "starts"), endsOn: str(f, "ends"), visibility: str(f, "visibility"),
    };
    const problem = challengeProblem(c, todayIn(await getTz()));
    if (problem) return { ok: false, message: problem };
    const { data, error } = await sb.from("ride_challenges").insert({
      title: c.title, about: c.about || null, measure: c.measure, target: c.target ? storedTarget(c.measure as Measure, Number(c.target), await getUnits()) : null,
      starts_on: c.startsOn, ends_on: c.endsOn, visibility: c.visibility,
    }).select("id").single();
    if (error || !data) return { ok: false, message: savedError(error, "add challenge").error };
    const id = (data as { id: string }).id;
    const join = await sb.rpc("ride_challenge_join", { p_challenge: id });
    revalidatePath("/ride/challenges");
    return { ok: true, id, message: join.error ? "Challenge made. Open it and tap Join." : "Challenge made, and you're in it." };
  } catch {
    return { ok: false, message: NO_SIGNAL };
  }
}
