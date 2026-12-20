import "server-only";
import { cache } from "react";
import { shortCached } from "@core/data/user-cache";
import { db } from "@core/data/db";

// horsegpt.data_stamp(): a number that changes whenever any horse, tie, share, breeding, barn horse/member, block,
// care record or expense changes (20261217310200). A member's answer kept under the current number is still right;
// a change anywhere moves the number and the next page asks the database again. Kept at most 60 s either way.
// Asked once per page (React cache). Load test Dec 16: care_records + my_horses were ~25% of database time.
const BARE_60_000 = 60_000;
export const dataStamp = cache(async (): Promise<string | null> => {
  const { sb, userId } = await db();
  if (!userId) return null;
  try {
    const { data, error } = await sb.rpc("data_stamp");
    return error || data == null ? null : String(data);
  } catch {
    return null;
  }
});

/** Keep `fn`'s answer for this member while data_stamp() is unchanged (max 60 s). Never keeps a failed answer. */
export async function stampCached<T>(name: string, args: unknown, fn: () => Promise<T>, failed: (v: T) => boolean): Promise<T> {
  const { userId } = await db();
  const st = userId ? await dataStamp() : null;
  if (!userId || st == null) return fn();
  const key = `u:${userId}:${name}:${st}:${JSON.stringify(args ?? null)}`;
  try {
    return await shortCached(key, BARE_60_000, async () => {
      const v = await fn();
      if (failed(v)) throw Object.assign(new Error("not kept"), { value: v });
      return v;
    });
  } catch (e) {
    const v = (e as { value?: T }).value;
    if (v !== undefined) return v;
    return fn();
  }
}
