"use server";
import { redirect } from "next/navigation";
import { deletePlan } from "../data/plans";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function deletePlanAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await deletePlan(id);
  refresh();
  redirect("/ride/plans");
}
