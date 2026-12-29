import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { RACES_READ } from "../config/limits";

/** Horse names by entry id. A horse I may not see is left out; `state` tells that apart from names that didn't load. */
export async function runnerNames(ids: (string | null)[]): Promise<{ names: Map<string, string>; state: Loaded<unknown>["state"] }> {
  const { sb } = await db();
  const wanted = [...new Set(ids.filter((x): x is string => Boolean(x)))], names = new Map<string, string>();
  for (let i = 0; i < wanted.length; i += RACES_READ) {
    const r = await loadRows<{ id: string; horse_name: string }>(sb.from("race_entries").select("id,horse_name").in("id", wanted.slice(i, i + RACES_READ)));
    if (r.state !== "ok") return { names: new Map(), state: r.state };
    for (const x of r.rows) names.set(x.id, x.horse_name);
  }
  return { names, state: "ok" };
}
