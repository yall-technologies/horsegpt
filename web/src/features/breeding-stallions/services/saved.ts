import "server-only";
import { revalidatePath } from "next/cache";
import type { Result } from "../domain/form";

/** Refreshes every breeding and stallion screen, and says what was saved. */
export function saved(message: string): Result {
  revalidatePath("/breeding", "layout");
  revalidatePath("/stallions", "layout");
  return { ok: true, message };
}
