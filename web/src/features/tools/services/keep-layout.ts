import "server-only";
import { revalidatePath } from "next/cache";
import { addLayout, countLayouts } from "../data/arena-layouts";
import type { Layout } from "../domain/arena";
import { loadToolsRules } from "./load-tools-rules";

export type ActionResult = { ok: boolean; message: string };

/** Adds a layout, unless the member already keeps as many as Admin allows. */
export async function keepLayout(l: Layout): Promise<{ id: string } | ActionResult> {
  const [{ layoutsMax }, have] = await Promise.all([loadToolsRules(), countLayouts()]);
  if (have >= layoutsMax) return { ok: false, message: `You have ${layoutsMax} layouts, as many as you can keep. Delete one first.` };
  const r = await addLayout(l);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/arena");
  return { id: r.id };
}
