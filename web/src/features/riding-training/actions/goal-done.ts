"use server";
import { setGoalDone } from "../data/rider-goals";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function goalDoneAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await setGoalDone(id, str(f, "done", 1) !== "0");
  refresh();
}
