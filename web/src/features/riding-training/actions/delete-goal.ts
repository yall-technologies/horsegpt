"use server";
import { deleteGoal } from "../data/rider-goals";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function deleteGoalAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await deleteGoal(id);
  refresh();
}
