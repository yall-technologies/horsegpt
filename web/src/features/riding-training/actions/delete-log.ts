"use server";
import { redirect } from "next/navigation";
import { deleteLog } from "../data/ride-write";
import { refresh, str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function deleteLogAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id) await deleteLog(id);
  refresh();
  redirect("/ride?deleted=1");
}
