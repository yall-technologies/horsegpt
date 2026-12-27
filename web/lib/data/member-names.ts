import "server-only";
import { db } from "@core/data/db";

/** The names members go by, for people a record already ties to the reader. */
export async function memberNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const { sb } = await db();
  const people = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  const names = await Promise.all(people.map(async (p) => (await sb.rpc("display_name", { p_user: p })).data as string | null));
  return new Map(people.map((p, i) => [p, names[i] || "A member"]));
}
