import "server-only";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/community/action-form";
import type { Sent } from "./call";

export type BizAction = (prev: ActionResult, form: FormData) => Promise<ActionResult>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: string): boolean => UUID.test(v);
export const STALE: ActionResult = { ok: false, message: "Reload the page and try again." };
export const no = (message: string): ActionResult => ({ ok: false, message });

/** Every screen that shows a business reads it again after a change. */
export function bizChanged() {
  for (const path of ["/directory", "/businesses", "/profiles", "/book"]) revalidatePath(path, "layout");
}
/** Turns what the database said into what the form shows, and refreshes the screens when it worked. */
export function told(r: Sent<unknown>, done: string): ActionResult {
  if (!r.ok) return no(r.error);
  bizChanged();
  return { ok: true, message: done };
}
