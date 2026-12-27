"use server";
import { revalidatePath } from "next/cache";
import { dropRigCheck } from "../data/rigs";
import { uuidOrNull, type FormResult } from "../domain/form";
import { cancelRigDue } from "../server/rig-calendar";
import { refresh } from "../server/rigs-shared";

export async function dropRigCheckAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "id");
  if (!id) return { ok: false, message: "That isn't there any more." };
  const r = await dropRigCheck(id);
  if (!r.ok) return { ok: false, message: r.error };
  await cancelRigDue(id);
  refresh();
  revalidatePath("/calendar");
  return { ok: true, message: "Deleted that line." };
}
