import "server-only";
import { revalidatePath } from "next/cache";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { say, type FormResult } from "@core/forms/read";
import { marketProblem } from "@features/marketplace";
import { counterProblem } from "../domain/problems";

// How this app talks to the database, always as the signed-in member: its access rules decide.
export async function readRows<T>(fn: string, args: Record<string, unknown>): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc(fn, args);
  return loaded((data ?? []) as T[], error, fn);
}
export const wordsFor = (message: string | undefined): string | null => counterProblem(message) ?? marketProblem(message);

export async function change<T = unknown>(fn: string, args: Record<string, unknown>): Promise<Saved<T>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc(fn, args);
  if (!error) return { ok: true, id: data as T };
  const words = wordsFor(error.message);
  return words ? { ok: false, error: words } : savedError(error, fn);
}
/** What every action does last: say what went wrong, or read the app's screens again and say what was saved. */
export function after(r: Saved<unknown>, message: string): FormResult {
  if (!r.ok) return say(false, r.error);
  revalidatePath("/counter", "layout");
  for (const p of ["/pos", "/my-store", "/shop/manage", "/shop/orders", "/barn/stock"]) revalidatePath(p);
  revalidatePath("/shop/[id]", "page");
  return say(true, message);
}
