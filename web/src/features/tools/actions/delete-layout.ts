"use server";
import { revalidatePath } from "next/cache";
import { deleteLayout } from "../data/arena-layouts";
import type { ActionResult } from "../services/keep-layout";
import { OFFLINE, isUuid } from "../domain/form";

export async function deleteLayoutAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That layout is gone." };
    const r = await deleteLayout(id);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/arena");
    return { ok: true, message: "Layout deleted." };
  } catch { return { ok: false, message: OFFLINE }; }
}
