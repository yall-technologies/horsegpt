"use server";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { feedTick } from "@/lib/data/barn";
import { barnOn, OFF_NOTE } from "../data/barn-on";
import { barnChanged, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

/** Marks one feeding given today, or takes it back. */
export async function tickFeed(plan: string, on: boolean): Promise<Told> {
  if (!isId(plan)) return { ok: false, message: "Reload the page and try again." };
  if (!(await barnOn())) return { ok: false, message: OFF_NOTE };
  const r = await feedTick(plan, todayIn(await getTz()), on, null);
  if (!r.ok) return { ok: false, message: r.error };
  barnChanged();
  return { ok: true, message: on ? "Fed." : "Not fed yet." };
}
