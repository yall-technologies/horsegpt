import "server-only";
import { revalidatePath } from "next/cache";
import type { Result } from "../domain/form";
import { callDb } from "./call-db";

/** One button: runs a database function, refreshes the breeding screens and says what happened. */
export async function act(fn: string, args: Record<string, unknown>, done: string): Promise<Result> {
  const r = await callDb(fn, args);
  if (!r.ok) return r;
  revalidatePath("/breeding", "layout");
  revalidatePath("/stallions", "layout");
  return { ok: true, message: done };
}
export const refuse = (message: string): Result => ({ ok: false, message });
