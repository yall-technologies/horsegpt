"use server";
import { revalidatePath } from "next/cache";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";
import { markOlderGoal } from "../data/all-goals";

export async function olderGoalDoneAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await markOlderGoal(id, str(f, "done", 1) !== "0");
  refresh();
  revalidatePath("/goals");
}
