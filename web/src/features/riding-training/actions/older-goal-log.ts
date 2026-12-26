"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { addGoalLog } from "@/lib/data/riding";
import { getTz } from "@core/config/tz";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

/** One tap: counts today once on a goal I log by hand. */
export async function olderGoalLogAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await addGoalLog(id, todayIn(await getTz()), 1, null);
  refresh();
  revalidatePath("/goals");
}
