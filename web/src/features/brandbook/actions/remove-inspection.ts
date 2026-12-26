"use server";
import { revalidatePath } from "next/cache";
import { id, say, type FormResult } from "@features/cattle-stock";
import { change } from "@features/cattle-stock/server";

export async function removeInspectionAction(_: FormResult, f: FormData): Promise<FormResult> {
  const inspection = id(f, "id");
  if (!inspection) return say(false, "That inspection isn't there any more.");
  const r = await change("brand_inspection_remove", { p_id: inspection });
  if (!r.ok) return say(false, r.error);
  revalidatePath("/brands", "layout");
  return say(true, "Inspection deleted.");
}
