import "server-only";
import { db } from "@core/data/db";

/** The names of a few members, by id. */
export async function namesOf(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const { sb } = await db();
  const wanted = [...new Set(ids.filter((i): i is string => Boolean(i)))];
  const found = await Promise.all(wanted.map(async (id) => [id, (await sb.rpc("display_name", { p_user: id })).data] as const));
  return new Map(found.filter((f): f is [string, string] => typeof f[1] === "string" && f[1] !== ""));
}
