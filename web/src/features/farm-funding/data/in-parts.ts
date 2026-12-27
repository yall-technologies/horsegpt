import type { Loaded } from "@core/data/safe";
import { batches } from "../../../core/data/batches.ts";

/** Reads the rows with these ids, a part of the list at a time so no web address gets too long. One part that fails fails the whole read: a short list would look complete. */
export async function inParts<T>(ids: readonly string[], read: (some: string[]) => PromiseLike<Loaded<T>>): Promise<Loaded<T>> {
  const parts = await Promise.all(batches(ids).map(read)), bad = parts.find((p) => p.state !== "ok");
  return bad ? { rows: [], state: bad.state } : { rows: parts.flatMap((p) => p.rows), state: "ok" };
}
