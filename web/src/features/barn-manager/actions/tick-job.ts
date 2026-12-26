"use server";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

/** Ticks one job on a horse for today, or takes the tick off again. */
export async function tickJob(barn: string, job: string, on: boolean): Promise<Told> {
  if (!isId(barn) || !isId(job)) return { ok: false, message: "Reload the page and try again." };
  const row = { barn_id: barn, job_id: job, on_date: todayIn(await getTz()) };
  const r = await send("barn_job_ticks", (sb) => (on
    ? sb.from("barn_job_ticks").upsert(row, { onConflict: "job_id,on_date", ignoreDuplicates: true })
    : sb.from("barn_job_ticks").delete().eq("job_id", job).eq("on_date", row.on_date)));
  return told(r, on ? "Done." : "Not done yet.");
}
