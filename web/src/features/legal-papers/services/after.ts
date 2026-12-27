import "server-only";
import { revalidatePath } from "next/cache";
import type { Saved } from "@core/data/db";
import { say, type FormResult } from "../domain/form";

/** What every action does last: say what went wrong, or refresh this app's screens and say what was saved. */
export function after(r: Saved<unknown>, message: string): FormResult {
  if (!r.ok) return say(false, r.error);
  revalidatePath("/deal-papers", "layout");
  return say(true, message);
}
