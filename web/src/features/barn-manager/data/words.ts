import "server-only";
import { revalidatePath } from "next/cache";
import type { Sent } from "./call";

export type Told = { ok: boolean; message: string; id?: string };

/** Every barn screen reads again after a change, and so do Today and the calendar. */
export function barnChanged() {
  revalidatePath("/barn", "layout");
  for (const path of ["/today", "/calendar"]) revalidatePath(path);
}
export function told(r: Sent, done: string): Told {
  if (!r.ok) return { ok: false, message: r.error };
  barnChanged();
  return { ok: true, message: done };
}
