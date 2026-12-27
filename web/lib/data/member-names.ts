import "server-only";
import { db } from "@core/data/db";

/** The names members go by. Somebody under 18 shows as "Young rider T. S." to anyone who isn't connected to them. */
export async function memberNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const { sb } = await db();
  const people = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  const names = await Promise.all(people.map(async (p) => (await sb.rpc("safe_name", { p_user: p })).data as string | null));
  return new Map(people.map((p, i) => [p, names[i] || "A member"]));
}
