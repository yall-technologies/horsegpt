import "server-only";
import type { Result } from "../domain/form";
import { callDb } from "./call-db";
import { saved } from "./saved";

/** One button: runs a database function, refreshes the breeding screens and says what happened. */
export async function act(fn: string, args: Record<string, unknown>, done: string): Promise<Result> {
  const r = await callDb(fn, args);
  if (!r.ok) return r;
  return saved(done);
}
