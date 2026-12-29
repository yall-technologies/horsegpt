"use server";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { reportProblem } from "@/lib/data/barn-deep";
import { barnOn, OFF_NOTE } from "../data/barn-on";
import { barnChanged, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

/** Puts what somebody saw on the horse's record and tells its owner in the app. */
export async function tellTrouble(barn: string, horse: string, words: string): Promise<Told> {
  if (!isId(barn) || !isId(horse)) return { ok: false, message: "Reload the page and try again." };
  if (!(await barnOn())) return { ok: false, message: OFF_NOTE };
  if (!words.trim()) return { ok: false, message: "Say what you see, even a few words." };
  const r = await reportProblem({ animalId: horse, round: "Barn walk", item: "Looked over", note: words.trim(), photo: false, barnId: barn, date: todayIn(await getTz()) });
  if (!r.ok) return { ok: false, message: r.error };
  barnChanged();
  return { ok: true, message: r.id === "told" ? "Saved on the horse's record. Its owner was told." : "Saved on the horse's record." };
}
