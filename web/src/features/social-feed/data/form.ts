import "server-only";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/community/action-form";
import type { Sent } from "./call";

export type SocialAction = (prev: ActionResult, form: FormData) => Promise<ActionResult>;
export const STALE: ActionResult = { ok: false, message: "Reload the page and try again." };
export const field = (f: FormData, key: string): string => String(f.get(key) ?? "").trim();

/** Every screen that shows posts reads them again after a change. */
export function postsChanged() {
  for (const path of ["/feed", "/members", "/profiles", "/groups"]) revalidatePath(path, "layout");
}

/** Turns what the database said into what the form shows, and refreshes the screens when it worked. */
export function told(r: Sent<unknown>, done: string, after: () => void = postsChanged): ActionResult {
  if (!r.ok) return { ok: false, message: r.error };
  after();
  return { ok: true, message: done };
}
