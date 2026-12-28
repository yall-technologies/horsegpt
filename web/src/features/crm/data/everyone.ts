import "server-only";
import { ask } from "@core/desk/call";
import { BATCH } from "@core/data/batches";
import type { Loaded } from "@core/data/safe";
import type { Person } from "../domain/person";

/** The whole list, read a batch at a time. Stops early once enough says it has what it came for. "off" reads the people taken off the list. */
export async function everyone(page: string, enough?: (rows: Person[]) => boolean, stage?: "off"): Promise<Loaded<Person>> {
  const rows: Person[] = [];
  for (;;) {
    const next = await ask<Person>("crm_list", { p_page: page, p_stage: stage ?? null, p_skip: rows.length, p_limit: BATCH });
    if (next.state !== "ok") return next;
    rows.push(...next.rows);
    if (rows.length >= (next.rows[0]?.total ?? 0) || enough?.(next.rows)) return { state: "ok", rows };
  }
}
