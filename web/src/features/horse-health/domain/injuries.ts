import type { CareRecord } from "@/lib/data/care";

/** How many records name each spot on the body. */
export function spotCounts(records: CareRecord[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of records) for (const key of r.details.spots ?? []) out.set(key, (out.get(key) ?? 0) + 1);
  return out;
}
export const recordsAt = (records: CareRecord[], spot: string) => records.filter((r) => !spot || r.details.spots?.includes(spot));
