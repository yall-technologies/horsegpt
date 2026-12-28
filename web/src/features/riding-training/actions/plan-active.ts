"use server";
import { setPlanActive } from "../data/plans";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function planActiveAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await setPlanActive(id, str(f, "active", 1) === "1");
  refresh();
}
