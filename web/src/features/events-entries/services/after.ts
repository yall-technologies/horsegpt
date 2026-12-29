import "server-only";
import { revalidatePath } from "next/cache";
import type { Saved } from "@core/data/db";
import { say, type FormResult } from "../domain/form";

/** What every action does last: say what went wrong, or refresh the screens that show it and say what was saved. */
export function after(r: Saved<unknown>, message: string, ...paths: string[]): FormResult {
  if (!r.ok) return say(false, r.error);
  for (const p of paths) revalidatePath(p);
  return say(true, message);
}
