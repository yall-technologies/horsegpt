import "server-only";
import { getTz } from "@core/config/tz";
import { isYmd, todayIn } from "@/lib/care-dates";
import { id, ids, text } from "../domain/form";

/** Who a log is for: the animals ticked, or a whole herd. */
export const target = (f: FormData) => ({ p_ids: ids(f, "ids"), p_herd: id(f, "herd") });
export const nobody = (t: { p_ids: string[]; p_herd: string | null }) => !t.p_ids.length && !t.p_herd;
export const PICK = "Pick at least one animal or a herd.";
export const BAD_DAY = "Pick today or a day before it.";
/** The day on the form, today when it is empty, null when it is wrong or hasn't come yet. */
export async function dayOf(f: FormData, k = "day"): Promise<string | null> {
  const day = text(f, k), today = todayIn(await getTz());
  return !day ? today : isYmd(day) && day <= today ? day : null;
}
