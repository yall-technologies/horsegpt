"use server";
import { revalidatePath } from "next/cache";
import { renameLayout } from "../data/arena-layouts";
import { MOST } from "../domain/arena";
import type { ActionResult } from "../services/keep-layout";
import { OFFLINE, isUuid } from "../domain/form";

export async function renameLayoutAction(id: string, name: string): Promise<ActionResult> {
  try {
    const n = name.trim().slice(0, MOST.name);
    if (!isUuid(id)) return { ok: false, message: "That layout is gone." };
    if (!n) return { ok: false, message: "Give the layout a name." };
    const r = await renameLayout(id, n);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/arena");
    return { ok: true, message: `Renamed to "${n}".` };
  } catch { return { ok: false, message: OFFLINE }; }
}
