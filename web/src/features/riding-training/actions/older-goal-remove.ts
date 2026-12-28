"use server";
import { revalidatePath } from "next/cache";
import { deleteGoal } from "@/lib/data/riding";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function olderGoalRemoveAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await deleteGoal(id);
  refresh();
  revalidatePath("/goals");
}
