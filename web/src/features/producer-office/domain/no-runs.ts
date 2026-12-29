type EntryLike = { id: string; class_id: string; status: string; rider_name: string | null; horse_name: string | null };

/** Entries of a side pot or carryover that are in, but have no run brought over from the first class. */
export function withoutRuns(classId: string, entries: EntryLike[], results: { entry_id: string | null }[]): string[] {
  const has = new Set(results.map((r) => r.entry_id));
  return entries.filter((e) => e.class_id === classId && e.status !== "scratched" && e.status !== "cancelled" && !has.has(e.id))
    .map((e) => `${e.rider_name ?? "Rider"} on ${e.horse_name ?? "horse"}`);
}
